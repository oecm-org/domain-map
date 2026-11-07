// Package store keeps the records of money movements in the wallet database: payments.transfers
// for every movement and payments.top_ups for the card details of top-ups.
package store

import (
	"context"
	"errors"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgxpool"

	"gitlab.example.com/wallet/wallet-platform/transfer-service/internal/movement"
)

type Store struct{ pool *pgxpool.Pool }

func Open(url string) *Store {
	pool, err := pgxpool.New(context.Background(), url)
	if err != nil {
		panic(err)
	}
	return &Store{pool: pool}
}

func NewID() string { return uuid.NewString() }

const insertMovement = `
INSERT INTO payments.transfers
  (movement_id, kind, status, from_wallet_id, to_wallet_id, amount, currency, quote_id, idempotency_key)
VALUES ($1, $2, $3, NULLIF($4, '')::uuid, NULLIF($5, '')::uuid, $6, $7, NULLIF($8, ''), $9)`

func (s *Store) insert(ctx context.Context, tx pgx.Tx, m *movement.Movement) error {
	_, err := tx.Exec(ctx, insertMovement, m.MovementID, m.Kind, m.Status, m.FromWalletID, m.ToWalletID,
		m.Amount, m.Currency, m.QuoteID, m.IdempotencyKey)
	return err
}

// SaveTopUp stores a pending top-up in both tables, in one transaction.
func (s *Store) SaveTopUp(ctx context.Context, m *movement.Movement) error {
	return pgx.BeginFunc(ctx, s.pool, func(tx pgx.Tx) error {
		if err := s.insert(ctx, tx, m); err != nil {
			return err
		}
		_, err := tx.Exec(ctx,
			`INSERT INTO payments.top_ups (movement_id, wallet_id, amount, currency) VALUES ($1, $2, $3, $4)`,
			m.MovementID, m.ToWalletID, m.Amount, m.Currency)
		return err
	})
}

func (s *Store) SaveTransfer(ctx context.Context, m *movement.Movement) error {
	return pgx.BeginFunc(ctx, s.pool, func(tx pgx.Tx) error { return s.insert(ctx, tx, m) })
}

func (s *Store) SaveRejected(ctx context.Context, m *movement.Movement, reason string) {
	_ = pgx.BeginFunc(ctx, s.pool, func(tx pgx.Tx) error { return s.insert(ctx, tx, m) })
}

func (s *Store) SetStatus(ctx context.Context, movementID string, status movement.Status) {
	_, _ = s.pool.Exec(ctx, `UPDATE payments.transfers SET status = $2 WHERE movement_id = $1`, movementID, status)
}

func (s *Store) SetProviderReference(ctx context.Context, movementID, reference string) {
	_, _ = s.pool.Exec(ctx, `UPDATE payments.top_ups SET provider_reference = $2 WHERE movement_id = $1`, movementID, reference)
}

// ClaimProviderEvent records the eventId of a payment result on its movement. It returns false
// when the eventId was already recorded: the unique index transfers_by_provider_event refuses it.
func (s *Store) ClaimProviderEvent(ctx context.Context, movementID, eventID string) (bool, error) {
	_, err := s.pool.Exec(ctx,
		`UPDATE payments.transfers SET provider_event_id = $2 WHERE movement_id = $1 AND provider_event_id IS NULL`,
		movementID, eventID)
	var pgErr *pgconn.PgError
	if errors.As(err, &pgErr) && pgErr.Code == "23505" {
		return false, nil
	}
	if err != nil {
		return false, err
	}
	var recorded string
	err = s.pool.QueryRow(ctx, `SELECT provider_event_id FROM payments.transfers WHERE movement_id = $1`, movementID).Scan(&recorded)
	return recorded == eventID, err
}

func (s *Store) ByIdempotencyKey(ctx context.Context, key string) (*movement.Movement, bool) {
	m, err := s.one(ctx, `WHERE idempotency_key = $1`, key)
	return m, err == nil
}

func (s *Store) ByProviderReference(ctx context.Context, reference string) (*movement.Movement, error) {
	return s.one(ctx, `JOIN payments.top_ups u USING (movement_id) WHERE u.provider_reference = $1`, reference)
}

// RefundFor creates the refund movement of a completed top-up.
func (s *Store) RefundFor(ctx context.Context, topUpMovementID string) (*movement.Movement, error) {
	topUp, err := s.one(ctx, `WHERE movement_id = $1 AND kind = 'top-up' AND status = 'completed'`, topUpMovementID)
	if err != nil {
		return nil, err
	}
	refund := &movement.Movement{
		MovementID: NewID(), Kind: movement.Refund, Status: movement.Pending,
		FromWalletID: topUp.ToWalletID, Amount: topUp.Amount, Currency: topUp.Currency,
		IdempotencyKey: "refund:" + topUp.MovementID,
	}
	return refund, s.SaveTransfer(ctx, refund)
}

func (s *Store) one(ctx context.Context, where string, args ...any) (*movement.Movement, error) {
	var m movement.Movement
	var from, to, quote *string
	err := s.pool.QueryRow(ctx, `
SELECT movement_id, kind, status, from_wallet_id::text, to_wallet_id::text, amount::text, currency,
       quote_id, idempotency_key, created_at
  FROM payments.transfers `+where, args...).
		Scan(&m.MovementID, &m.Kind, &m.Status, &from, &to, &m.Amount, &m.Currency, &quote, &m.IdempotencyKey, &m.CreatedAt)
	if from != nil {
		m.FromWalletID = *from
	}
	if to != nil {
		m.ToWalletID = *to
	}
	if quote != nil {
		m.QuoteID = *quote
	}
	return &m, err
}
