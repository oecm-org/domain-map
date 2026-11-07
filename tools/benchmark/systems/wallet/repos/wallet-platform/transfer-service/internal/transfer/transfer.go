// Package transfer moves money between two wallets of a customer, converting the currency with
// an exchange quote when the wallets differ.
package transfer

import (
	"context"
	"time"

	"gitlab.example.com/wallet/wallet-platform/transfer-service/internal/clients"
	"gitlab.example.com/wallet/wallet-platform/transfer-service/internal/events"
	"gitlab.example.com/wallet/wallet-platform/transfer-service/internal/ledger"
	"gitlab.example.com/wallet/wallet-platform/transfer-service/internal/movement"
	"gitlab.example.com/wallet/wallet-platform/transfer-service/internal/store"
)

type Command struct {
	CustomerID     string `json:"customerId"`
	FromWalletID   string `json:"fromWalletId"`
	ToWalletID     string `json:"toWalletId"`
	Amount         string `json:"amount"`
	Currency       string `json:"currency"`
	QuoteID        string `json:"quoteId,omitempty"`
	IdempotencyKey string `json:"idempotencyKey"`
}

type Service struct {
	Store  *store.Store
	Risk   *clients.Risk
	Wallet *clients.Wallet
	Quotes *clients.Quotes
	Events *events.Publisher
	Ledger *ledger.Publisher
}

func (s Service) Run(ctx context.Context, cmd Command) (*movement.Movement, error) {
	if existing, ok := s.Store.ByIdempotencyKey(ctx, cmd.IdempotencyKey); ok {
		return existing, nil
	}
	m := &movement.Movement{
		MovementID:     store.NewID(),
		Kind:           movement.Transfer,
		FromWalletID:   cmd.FromWalletID,
		ToWalletID:     cmd.ToWalletID,
		Amount:         cmd.Amount,
		Currency:       cmd.Currency,
		QuoteID:        cmd.QuoteID,
		IdempotencyKey: cmd.IdempotencyKey,
		CreatedAt:      time.Now().UTC(),
	}

	decision, err := s.Risk.Assess(ctx, cmd.CustomerID, m)
	if err != nil {
		return nil, err
	}
	if !decision.Approved {
		m.Status = movement.Rejected
		s.Store.SaveRejected(ctx, m, decision.Reason)
		return nil, movement.ErrRiskRejected
	}

	credit := clients.Money{Amount: cmd.Amount, Currency: cmd.Currency}
	if cmd.QuoteID != "" {
		quote, err := s.Quotes.Confirm(ctx, cmd.QuoteID) // ErrQuoteExpired on 409
		if err != nil {
			return nil, err
		}
		credit = quote.Buy
	}

	reservation, err := s.Wallet.Reserve(ctx, cmd.FromWalletID, cmd.Amount, cmd.Currency, cmd.IdempotencyKey)
	if err != nil {
		return nil, err // ErrInsufficientFunds when the wallet does not hold enough
	}
	if _, err := s.Wallet.Apply(ctx, cmd.FromWalletID, clients.Negate(cmd.Amount), cmd.Currency, cmd.IdempotencyKey+":debit", reservation); err != nil {
		return nil, err
	}
	if _, err := s.Wallet.Apply(ctx, cmd.ToWalletID, credit.Amount, credit.Currency, cmd.IdempotencyKey+":credit", ""); err != nil {
		return nil, err
	}

	m.Status = movement.Completed
	if err := s.Store.SaveTransfer(ctx, m); err != nil {
		return nil, err
	}
	go s.Ledger.Send(context.WithoutCancel(ctx), ledger.EntryFor(m, credit))
	go s.Events.StatusChanged(context.WithoutCancel(ctx), m)
	return m, nil
}
