// Package refund pays a top-up back to the card. Refunds are approved in the support tools,
// which call POST /internal/refunds; that route is not part of the published internal API.
package refund

import (
	"context"
	"time"

	"gitlab.example.com/wallet/wallet-platform/transfer-service/internal/clients"
	"gitlab.example.com/wallet/wallet-platform/transfer-service/internal/store"
)

type Service struct {
	Store    *store.Store
	Provider *clients.Provider
}

// Start asks the provider for the refund; the wallet is debited when the provider's result
// arrives (package payment), which can take up to a day.
func (s Service) Start(ctx context.Context, topUpMovementID string) error {
	m, err := s.Store.RefundFor(ctx, topUpMovementID)
	if err != nil {
		return err
	}
	// Up to 5 attempts, starting 2 s apart and doubling.
	_, err = clients.Retry(ctx, 5, 2*time.Second, func() (string, error) {
		return s.Provider.Refund(ctx, m.MovementID, m.Amount, m.Currency)
	})
	return err
}
