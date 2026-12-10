package in.bhuvans.spendora.capture;

import java.util.regex.Pattern;

final class MessageFilter {
    private static final Pattern AMOUNT = Pattern.compile("(?i)(?:\\bINR|\\bRS\\.?|₹)\\s*[0-9]");
    private static final Pattern EXCLUDED = Pattern.compile("(?i)\\b(otp|verification code|one.time password|failed|declined|unsuccessful)\\b");
    enum Decision { MATCH, NO_AMOUNT, EXCLUDED }
    static Decision check(String message) {
        if (message == null || message.trim().isEmpty() || !AMOUNT.matcher(message).find()) return Decision.NO_AMOUNT;
        return EXCLUDED.matcher(message).find() ? Decision.EXCLUDED : Decision.MATCH;
    }
}
