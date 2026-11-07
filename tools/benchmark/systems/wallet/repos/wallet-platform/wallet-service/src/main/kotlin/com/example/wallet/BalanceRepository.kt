package com.example.wallet

import org.springframework.jdbc.core.JdbcTemplate
import org.springframework.stereotype.Repository
import org.springframework.transaction.annotation.Transactional
import wallet.funds.v1.WalletFundsOuterClass.*
import java.util.UUID
import java.util.concurrent.ConcurrentHashMap

@Repository
class BalanceRepository(private val jdbc: JdbcTemplate) {

    /** Open reservations, by reservation ID; a restart releases them through the nightly sweep. */
    private val reservations = ConcurrentHashMap<String, Pair<String, Money>>()

    /** Idempotency keys of the balance changes applied since start-up. */
    private val applied = ConcurrentHashMap.newKeySet<String>()

    fun walletsOf(customerId: UUID): List<WalletView> = jdbc.query(
        """
        SELECT w.wallet_id, w.currency, b.available, b.reserved
          FROM wallet.wallets w JOIN wallet.balances b ON b.wallet_id = w.wallet_id
         WHERE w.customer_id = ? AND w.status = 'open'
        """.trimIndent(),
        { rs, _ -> WalletView(rs.getObject(1, UUID::class.java), rs.getString(2), rs.getString(3), rs.getString(4)) },
        customerId,
    )

    /** Moves the amount from available to reserved; null when the wallet does not hold enough. */
    @Transactional
    fun reserve(walletId: String, amount: Money, idempotencyKey: String): Reservation? {
        val updated = jdbc.update(
            """
            UPDATE wallet.balances
               SET available = available - ?::numeric, reserved = reserved + ?::numeric,
                   version = version + 1, updated_at = now()
             WHERE wallet_id = ?::uuid AND available >= ?::numeric
            """.trimIndent(),
            amount.amount, amount.amount, walletId, amount.amount,
        )
        if (updated == 0) return null
        reservations[idempotencyKey] = walletId to amount
        return Reservation.newBuilder().setReservationId(idempotencyKey).setReserved(amount).build()
    }

    @Transactional
    fun apply(change: BalanceChange): BalanceChangeResult {
        val first = applied.add(change.idempotencyKey)
        if (first) {
            val reserved = reservations.remove(change.reservationId)?.second?.amount ?: "0"
            jdbc.update(
                """
                UPDATE wallet.balances
                   SET available = available + ?::numeric, reserved = reserved - ?::numeric,
                       version = version + 1, updated_at = now()
                 WHERE wallet_id = ?::uuid
                """.trimIndent(),
                change.delta.amount, reserved, change.walletId,
            )
        }
        val available = jdbc.queryForObject(
            "SELECT available FROM wallet.balances WHERE wallet_id = ?::uuid", String::class.java, change.walletId,
        )
        return BalanceChangeResult.newBuilder()
            .setAvailable(Money.newBuilder().setAmount(available).setCurrency(change.delta.currency))
            .setAlreadyApplied(!first)
            .build()
    }

    @Transactional
    fun release(reservationId: String): Reservation {
        val (walletId, amount) = reservations.remove(reservationId)
            ?: return Reservation.newBuilder().setReservationId(reservationId).build()
        jdbc.update(
            """
            UPDATE wallet.balances
               SET available = available + ?::numeric, reserved = reserved - ?::numeric,
                   version = version + 1, updated_at = now()
             WHERE wallet_id = ?::uuid
            """.trimIndent(),
            amount.amount, amount.amount, walletId,
        )
        return Reservation.newBuilder().setReservationId(reservationId).setReserved(amount).build()
    }
}
