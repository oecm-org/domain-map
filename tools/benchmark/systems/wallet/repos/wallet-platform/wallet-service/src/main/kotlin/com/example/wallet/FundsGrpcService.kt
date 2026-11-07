package com.example.wallet

import io.grpc.Status
import io.grpc.stub.StreamObserver
import net.devh.boot.grpc.server.service.GrpcService
import wallet.funds.v1.WalletFundsGrpc
import wallet.funds.v1.WalletFundsOuterClass.*

/**
 * wallet.funds.v1.WalletFunds, called by the transfer service to reserve, move and release
 * money. A balance change is applied once per idempotency key; a repeated call reports
 * already_applied instead of changing the balance again.
 */
@GrpcService
class FundsGrpcService(private val balances: BalanceRepository) : WalletFundsGrpc.WalletFundsImplBase() {

    override fun reserveFunds(request: ReserveFundsRequest, response: StreamObserver<Reservation>) {
        val reservation = balances.reserve(request.walletId, request.amount, request.idempotencyKey)
        if (reservation == null) {
            response.onError(Status.FAILED_PRECONDITION.withDescription("INSUFFICIENT_FUNDS").asException())
            return
        }
        response.onNext(reservation)
        response.onCompleted()
    }

    override fun applyBalanceChange(request: BalanceChange, response: StreamObserver<BalanceChangeResult>) {
        response.onNext(balances.apply(request))
        response.onCompleted()
    }

    override fun releaseFunds(request: ReleaseFundsRequest, response: StreamObserver<Reservation>) {
        response.onNext(balances.release(request.reservationId))
        response.onCompleted()
    }
}
