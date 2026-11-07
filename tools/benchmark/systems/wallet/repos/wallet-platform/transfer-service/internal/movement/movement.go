// Package movement holds what top-ups, transfers and refunds share: their record and the
// business rejections the API reports with status 422.
package movement

import "time"

type Kind string

const (
	TopUp    Kind = "top-up"
	Transfer Kind = "transfer"
	Refund   Kind = "refund"
)

type Status string

const (
	Pending   Status = "pending"
	Completed Status = "completed"
	Rejected  Status = "rejected"
	Failed    Status = "failed"
	Refunded  Status = "refunded"
)

type Movement struct {
	MovementID      string    `json:"movementId"`
	Kind            Kind      `json:"kind"`
	Status          Status    `json:"status"`
	FromWalletID    string    `json:"fromWalletId,omitempty"`
	ToWalletID      string    `json:"toWalletId,omitempty"`
	Amount          string    `json:"amount"`
	Currency        string    `json:"currency"`
	QuoteID         string    `json:"quoteId,omitempty"`
	IdempotencyKey  string    `json:"-"`
	ProviderEventID string    `json:"-"`
	CreatedAt       time.Time `json:"createdAt"`
}

// Rejection is a business reason not to move the money; Code is shown to clients.
type Rejection struct {
	Code    string
	Message string
}

func (r *Rejection) Error() string { return r.Code + ": " + r.Message }

var (
	// ErrRiskRejected: the risk service did not approve the movement.
	ErrRiskRejected = &Rejection{"RISK_REJECTED", "The movement was rejected by risk rules."}
	// ErrInsufficientFunds: the wallet service could not reserve the amount.
	ErrInsufficientFunds = &Rejection{"INSUFFICIENT_FUNDS", "The wallet does not hold enough money."}
	// ErrQuoteExpired: the exchange quote service refused the confirmation (HTTP 409).
	ErrQuoteExpired = &Rejection{"QUOTE_EXPIRED", "The exchange quote expired or was already used."}
)
