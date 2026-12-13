package in.bhuvans.spendora.capture;

import java.util.regex.Pattern;

final class MessageFilter {
    private static final Pattern AMOUNT = Pattern.compile("(?i)(?:\\bINR|\\bRS\\.?|₹)\\s*[0-9]");
    private static final Pattern EXCLUDED = Pattern.compile("(?i)\\b(otp|verification code|one.time password|failed|declined|unsuccessful)\\b");
    private static final Pattern TRANSACTION = Pattern.compile("(?i)\\b(debited|credited|spent|paid|withdrawn|purchase|refunded|reversed|refund)\\b|\\b(?:dr|cr)\\.?\\s*(?:inr|rs\\.?|₹)\\s*[0-9]|\\bsent\\s+(?:inr|rs\\.?|₹)\\s*[0-9][0-9,.]*\\s+from\\b");
    enum Decision { MATCH, NO_AMOUNT, EXCLUDED, NO_TRANSACTION }
    static Decision check(String message) {
        if (message == null || message.trim().isEmpty() || !AMOUNT.matcher(message).find()) return Decision.NO_AMOUNT;
        if (EXCLUDED.matcher(message).find()) return Decision.EXCLUDED;
        return TRANSACTION.matcher(message).find() ? Decision.MATCH : Decision.NO_TRANSACTION;
    }
}
