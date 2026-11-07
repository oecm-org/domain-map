package clients

import (
	"context"
	"strings"

	"google.golang.org/grpc"
	"google.golang.org/grpc/codes"
	"google.golang.org/grpc/credentials/insecure"
	"google.golang.org/grpc/status"

	fundsv1 "gitlab.example.com/wallet/wallet-platform/transfer-service/gen/wallet/funds/v1"
	"gitlab.example.com/wallet/wallet-platform/transfer-service/internal/movement"
)

type Money struct {
	Amount   string `json:"amount"`
	Currency string `json:"currency"`
}

// Wallet reserves, moves and releases money through the wallet service's gRPC API
// (wallet.funds.v1.WalletFunds, proto/wallet/funds/v1/wallet_funds.proto).
type Wallet struct{ client fundsv1.WalletFundsClient }

func NewWallet(addr string) *Wallet {
	conn, err := grpc.NewClient(addr, grpc.WithTransportCredentials(insecure.NewCredentials()))
	if err != nil {
		panic(err)
	}
	return &Wallet{client: fundsv1.NewWalletFundsClient(conn)}
}

func (w *Wallet) Reserve(ctx context.Context, walletID, amount, currency, key string) (string, error) {
	r, err := w.client.ReserveFunds(ctx, &fundsv1.ReserveFundsRequest{
		WalletId:       walletID,
		Amount:         &fundsv1.Money{Amount: amount, Currency: currency},
		IdempotencyKey: key,
	})
	if status.Code(err) == codes.FailedPrecondition {
		return "", movement.ErrInsufficientFunds
	}
	if err != nil {
		return "", err
	}
	return r.GetReservationId(), nil
}

// Apply changes a balance once per key; a repeated key reports already_applied.
func (w *Wallet) Apply(ctx context.Context, walletID, delta, currency, key, reservationID string) (Money, error) {
	r, err := w.client.ApplyBalanceChange(ctx, &fundsv1.BalanceChange{
		WalletId:       walletID,
		Delta:          &fundsv1.Money{Amount: delta, Currency: currency},
		IdempotencyKey: key,
		ReservationId:  reservationID,
	})
	if err != nil {
		return Money{}, err
	}
	return Money{r.GetAvailable().GetAmount(), r.GetAvailable().GetCurrency()}, nil
}

func (w *Wallet) Release(ctx context.Context, reservationID string) error {
	_, err := w.client.ReleaseFunds(ctx, &fundsv1.ReleaseFundsRequest{ReservationId: reservationID})
	return err
}

func Negate(amount string) string {
	if strings.HasPrefix(amount, "-") {
		return amount[1:]
	}
	return "-" + amount
}
