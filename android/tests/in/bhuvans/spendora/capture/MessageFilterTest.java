package in.bhuvans.spendora.capture;
public class MessageFilterTest {
    private static void check(String message, MessageFilter.Decision expected, String name) {
        MessageFilter.Decision result = MessageFilter.check(message);
        if (result != expected) throw new AssertionError(name + ": " + result);
    }
    public static void main(String[] args) {
        check("Sent Rs.270.00 from Example Bank to CAFE.", MessageFilter.Decision.MATCH, "UPI");
        check("Rs.5000.00 spent via debit card.", MessageFilter.Decision.MATCH, "card");
        check("A/c*1234 Dr Rs254.00 on 08-12-26 by MB 123 Fv.SHOP, Bal Rs228.05", MessageFilter.Decision.MATCH, "Union Bank debit");
        check("Your account debited INR 264.60", MessageFilter.Decision.MATCH, "INR");
        check("₹250 was paid", MessageFilter.Decision.MATCH, "rupee symbol");
        check("Your balance is Rs.100", MessageFilter.Decision.NO_TRANSACTION, "amount without transaction keyword");
        check("OTP 123456 for purchase of Rs.100", MessageFilter.Decision.EXCLUDED, "OTP");
        check("Payment of Rs.100 failed", MessageFilter.Decision.EXCLUDED, "failed payment");
        check("Received a message without an amount", MessageFilter.Decision.NO_AMOUNT, "no amount");
        check("The code RSXYZ is ready", MessageFilter.Decision.NO_AMOUNT, "currency prefix without amount");
        check("Lunch costs Rs.100", MessageFilter.Decision.NO_TRANSACTION, "personal price");
        System.out.println("Message filter checks passed");
    }
}
