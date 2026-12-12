package com.siddharth.tradesim_backend.bot.strategy;

import com.siddharth.tradesim_backend.bot.enums.BotArchetype;
import com.siddharth.tradesim_backend.bot.model.BotProfile;
import com.siddharth.tradesim_backend.bot.model.BotSimulationConfig;
import com.siddharth.tradesim_backend.bot.model.dto.BotAccountSnapshot;
import com.siddharth.tradesim_backend.bot.model.dto.OrderBookSnapshot;
import com.siddharth.tradesim_backend.exchange.model.Exchange;
import com.siddharth.tradesim_backend.stock.model.Stock;

public interface TradingBotStrategy {
    BotArchetype supportedArchetype();

    void execute(
            BotProfile bot,
            Stock stock,
            Exchange exchange,
            BotSimulationConfig config,
            OrderBookSnapshot book,
            BotAccountSnapshot account
    );
}