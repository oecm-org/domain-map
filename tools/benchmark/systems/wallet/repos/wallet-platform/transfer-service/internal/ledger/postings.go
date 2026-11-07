// Package ledger sends posting requests to the ledger in the data center. Messages go to the
// Kafka topic ledger.postings.v1 on the data center's brokers, over the site-to-site VPN.
package ledger

import (
	"context"
	"encoding/json"

	"github.com/segmentio/kafka-go"

	"gitlab.example.com/wallet/wallet-platform/transfer-service/internal/clients"
	"gitlab.example.com/wallet/wallet-platform/transfer-service/internal/movement"
)

const Topic = "ledger.postings.v1"

type Posting struct {
	Account  string `json:"account"`
	Side     string `json:"side"` // debit or credit
	Amount   string `json:"amount"`
	Currency string `json:"currency"`
}

// Entry is a postingRequested message: one journal entry whose postings balance per currency.
type Entry struct {
	EntryID        string    `json:"entryId"`
	IdempotencyKey string    `json:"idempotencyKey"`
	MovementID     string    `json:"movementId"`
	Postings       []Posting `json:"postings"`
}

type Publisher struct{ writer *kafka.Writer }

func NewPublisher(brokers []string) *Publisher {
	return &Publisher{writer: &kafka.Writer{
		Addr:         kafka.TCP(brokers...),
		Topic:        Topic,
		RequiredAcks: kafka.RequireAll,
	}}
}

func (p *Publisher) Send(ctx context.Context, e Entry) {
	value, _ := json.Marshal(e)
	_ = p.writer.WriteMessages(ctx, kafka.Message{Key: []byte(e.MovementID), Value: value})
}

// EntryFor books a movement: the wallet accounts against the clearing account of the currency.
// A converting transfer gets one balanced part per currency.
func EntryFor(m *movement.Movement, credit clients.Money) Entry {
	e := Entry{EntryID: m.MovementID, IdempotencyKey: "entry:" + m.IdempotencyKey, MovementID: m.MovementID}
	switch m.Kind {
	case movement.TopUp:
		e.Postings = pair("clearing:"+m.Currency, "wallet:"+m.ToWalletID, m.Amount, m.Currency)
	case movement.Refund:
		e.Postings = pair("wallet:"+m.FromWalletID, "clearing:"+m.Currency, m.Amount, m.Currency)
	default:
		e.Postings = append(pair("wallet:"+m.FromWalletID, "fx:"+m.Currency, m.Amount, m.Currency),
			pair("fx:"+credit.Currency, "wallet:"+m.ToWalletID, credit.Amount, credit.Currency)...)
	}
	return e
}

func pair(debit, credit, amount, currency string) []Posting {
	return []Posting{
		{Account: debit, Side: "debit", Amount: amount, Currency: currency},
		{Account: credit, Side: "credit", Amount: amount, Currency: currency},
	}
}
