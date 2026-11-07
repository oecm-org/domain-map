package com.example.wallet

import org.springframework.web.bind.annotation.GetMapping
import org.springframework.web.bind.annotation.PathVariable
import org.springframework.web.bind.annotation.RestController
import java.util.UUID

/** Read API for the gateway: the wallets of a customer with their balances. */
@RestController
class WalletController(private val balances: BalanceRepository) {

    @GetMapping("/internal/customers/{customerId}/wallets")
    fun listCustomerWallets(@PathVariable customerId: UUID): List<WalletView> =
        balances.walletsOf(customerId)
}

data class WalletView(val walletId: UUID, val currency: String, val available: String, val reserved: String)
