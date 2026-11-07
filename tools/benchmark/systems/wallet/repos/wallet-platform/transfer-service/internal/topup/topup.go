// Package topup adds money to a wallet from a card. The charge is confirmed later by the
// provider's payment result (package payment); until then the top-up stays pending.
package topup

import (
	"context"
	"time"

	"gitlab.example.com/wallet/wallet-platform/transfer-service/internal/clients"
	"gitlab.example.com/wallet/wallet-platform/transfer-service/internal/movement"
	"gitlab.example.com/wallet/wallet-platform/transfer-service/internal/store"
)

type Command struct {
	CustomerID     string `json:"customerId"`
	WalletID       string `json:"walletId"`
	Amount         string `json:"amount"`
	Currency       string `json:"currency"`
	CardToken      string `json:"cardToken"`
	IdempotencyKey string `json:"idempotencyKey"`
}

type Service struct {
	Store    *store.Store
	Risk     *clients.Risk
	Provider *clients.Provider
}

func (s Service) Start(ctx context.Context, cmd Command) (*movement.Movement, error) {
	if existing, ok := s.Store.ByIdempotencyKey(ctx, cmd.IdempotencyKey); ok {
		return existing, nil
	}
	m := &movement.Movement{
		MovementID:     store.NewID(),
		Kind:           movement.TopUp,
		ToWalletID:     cmd.WalletID,
		Amount:         cmd.Amount,
		Currency:       cmd.Currency,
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

	m.Status = movement.Pending
	if err := s.Store.SaveTopUp(ctx, m); err != nil {
		return nil, err
	}

	// Up to 3 attempts, 1 s, 2 s apart. The result arrives later as a callback.
	reference, err := clients.Retry(ctx, 3, time.Second, func() (string, error) {
		return s.Provider.Charge(ctx, cmd.CardToken, cmd.Amount, cmd.Currency, m.MovementID)
	})
	if err != nil {
		s.Store.SetStatus(ctx, m.MovementID, movement.Failed)
		return nil, err
	}
	s.Store.SetProviderReference(ctx, m.MovementID, reference)
	return m, nil
}
