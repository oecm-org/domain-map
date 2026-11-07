// Package payment applies the payment results that the provider sends to the public API and
// the gateway forwards here. A result can arrive minutes late and more than once.
package payment

import (
	"context"
	"log/slog"

	"gitlab.example.com/wallet/wallet-platform/transfer-service/internal/clients"
	"gitlab.example.com/wallet/wallet-platform/transfer-service/internal/events"
	"gitlab.example.com/wallet/wallet-platform/transfer-service/internal/ledger"
	"gitlab.example.com/wallet/wallet-platform/transfer-service/internal/movement"
	"gitlab.example.com/wallet/wallet-platform/transfer-service/internal/store"
)

type Result struct {
	EventID           string `json:"eventId"`
	ProviderReference string `json:"providerReference"`
	Outcome           string `json:"outcome"` // approved or declined
}

type Service struct {
	Store  *store.Store
	Wallet *clients.Wallet
	Events *events.Publisher
	Ledger *ledger.Publisher
	Logger *slog.Logger
}

func (s Service) Apply(ctx context.Context, r Result) error {
	m, err := s.Store.ByProviderReference(ctx, r.ProviderReference)
	if err != nil {
		return err
	}
	// Claims the result: the unique index on provider_event_id lets only the first
	// delivery of an eventId through. Later ones are answered as if they were new.
	claimed, err := s.Store.ClaimProviderEvent(ctx, m.MovementID, r.EventID)
	if err != nil {
		return err
	}
	if !claimed {
		s.Logger.Info("duplicate payment result ignored", "eventId", r.EventID, "movementId", m.MovementID)
		return nil
	}

	if r.Outcome == "declined" {
		s.Store.SetStatus(ctx, m.MovementID, movement.Failed)
		m.Status = movement.Failed
		s.Events.StatusChanged(ctx, m)
		return nil
	}

	amount := m.Amount
	walletID := m.ToWalletID
	if m.Kind == movement.Refund {
		amount = clients.Negate(m.Amount)
		walletID = m.FromWalletID
	}
	if _, err := s.Wallet.Apply(ctx, walletID, amount, m.Currency, m.IdempotencyKey, ""); err != nil {
		return err
	}
	m.Status = movement.Completed
	if m.Kind == movement.Refund {
		m.Status = movement.Refunded
	}
	s.Store.SetStatus(ctx, m.MovementID, m.Status)

	go s.Ledger.Send(context.WithoutCancel(ctx), ledger.EntryFor(m, clients.Money{Amount: m.Amount, Currency: m.Currency}))
	go s.Events.StatusChanged(context.WithoutCancel(ctx), m)
	return nil
}
