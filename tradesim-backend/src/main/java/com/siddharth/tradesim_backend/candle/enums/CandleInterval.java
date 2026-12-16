package com.siddharth.tradesim_backend.candle.enums;

import lombok.Getter;

import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.time.temporal.ChronoUnit;

@Getter
public enum CandleInterval {
    ONE_MINUTE(60),
    FIVE_MINUTES(300),
    FIFTEEN_MINUTES(900),
    ONE_HOUR(3600),
    ONE_DAY(86400);

    private final long seconds;

    CandleInterval(long seconds) {
        this.seconds = seconds;
    }

    public Instant resolveBucketStart(Instant timestamp, LocalDate exchangeDate) {
        if (this == ONE_DAY) {
            return exchangeDate.atStartOfDay(ZoneOffset.UTC).toInstant();
        }
        if (this == ONE_HOUR) {
            return timestamp.truncatedTo(ChronoUnit.HOURS);
        }
        long epochSecond = timestamp.getEpochSecond();
        long bucketEpoch = (epochSecond / seconds) * seconds;
        return Instant.ofEpochSecond(bucketEpoch);
    }
}