package api

import (
	"bytes"
	"fmt"
	"html/template"
	"strings"
)

type reviewEmailData struct {
	Name             string
	Items            []string
	TransactionCount int
	MessageCount     int
	ReviewURL        string
	Test             bool
}

// Inline styles and presentation tables keep the message compatible with common email clients.
var reviewEmailTemplate = template.Must(template.New("review").Parse(`<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Your Spendora review</title></head>
<body style="margin:0;padding:0;background:#efefed;color:#202521;font-family:Arial,Helvetica,sans-serif;">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#efefed;"><tr><td align="center" style="padding:32px 14px;">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:600px;background:#ffffff;border:1px solid #e3e8e4;border-radius:18px;overflow:hidden;">
<tr><td style="background:#141b18;padding:26px 30px;color:#f7faf8;font-size:20px;font-weight:bold;letter-spacing:-.5px;">spendora<span style="color:#8bc8ab;">.</span><span style="float:right;color:#a6b9ae;font-size:11px;letter-spacing:1px;line-height:25px;">YOUR REVIEW INBOX</span></td></tr>
<tr><td style="padding:34px 30px 14px;"><p style="margin:0 0 12px;color:#648472;font-size:12px;font-weight:bold;letter-spacing:1px;">A LITTLE MOMENT FOR YOUR MONEY</p>
<h1 style="margin:0 0 18px;font-size:27px;line-height:1.2;letter-spacing:-.8px;color:#1c2821;">A clearer picture starts here.</h1>
<p style="margin:0;color:#4f5f55;font-size:15px;line-height:1.7;">Hi {{.Name}},</p>{{if .Test}}<p style="margin:12px 0 0;color:#648472;font-size:13px;line-height:1.6;"><strong>Test email.</strong> This shows your review inbox now; it does not test the scheduled reminder.</p>{{end}}<p style="margin:12px 0 0;color:#4f5f55;font-size:15px;line-height:1.7;">{{if or .TransactionCount .MessageCount}}You have a few things waiting in your review inbox. Add the details when you have a moment.{{else}}There is nothing waiting for review right now. A scheduled reminder is only sent when items need review.{{end}}</p></td></tr>
<tr><td style="padding:14px 30px;"><table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#f3f7f4;border:1px solid #e3ece5;border-radius:12px;"><tr><td style="padding:18px;color:#34483b;font-size:14px;line-height:1.6;"><strong>{{.TransactionCount}}</strong> {{if eq .TransactionCount 1}}transaction{{else}}transactions{{end}} to review&nbsp;&nbsp; · &nbsp;&nbsp;<strong>{{.MessageCount}}</strong> {{if eq .MessageCount 1}}message{{else}}messages{{end}} needing attention</td></tr></table></td></tr>
{{if .Items}}<tr><td style="padding:14px 30px 4px;"><p style="margin:0 0 12px;color:#728077;font-size:11px;font-weight:bold;letter-spacing:1px;">WAITING FOR YOUR REVIEW</p><table role="presentation" width="100%" cellspacing="0" cellpadding="0">{{range .Items}}<tr><td style="border-bottom:1px solid #edf0ed;padding:12px 0;color:#25352b;font-size:14px;line-height:1.6;overflow-wrap:anywhere;">{{.}}</td></tr>{{end}}</table></td></tr>{{end}}
<tr><td style="padding:24px 30px 32px;"><a href="{{.ReviewURL}}" style="display:inline-block;background:#1d3e2e;color:#ffffff;text-decoration:none;padding:15px 22px;border-radius:9px;font-size:14px;font-weight:bold;">Open your review inbox &rarr;</a><p style="margin:18px 0 0;color:#758078;font-size:12px;line-height:1.7;">This list reflects your inbox when the email was prepared. Messages needing attention may require manual review.</p></td></tr>
<tr><td style="padding:22px 30px;background:#f7f8f6;border-top:1px solid #edf0ed;color:#7b877f;font-size:12px;line-height:1.6;">{{if .Test}}You requested this test in Spendora.{{else}}You’re receiving this because you enabled review reminders in Spendora.{{end}}<br>Manage your reminder time in your workspace settings.</td></tr>
</table><p style="margin:18px 0 0;color:#849087;font-size:12px;">A little more clarity, every day.</p></td></tr></table></body></html>`))

func renderReviewEmail(name string, items []string, messages int, reviewURL string) (string, string, error) {
	return renderReminderEmail(name, items, messages, reviewURL, false)
}

func renderReminderEmail(name string, items []string, messages int, reviewURL string, test bool) (string, string, error) {
	name = strings.Join(strings.Fields(name), " ")
	if name == "" {
		name = "there"
	}
	data := reviewEmailData{Name: name, Items: items, TransactionCount: len(items), MessageCount: messages, ReviewURL: reviewURL, Test: test}
	var html bytes.Buffer
	if err := reviewEmailTemplate.Execute(&html, data); err != nil {
		return "", "", err
	}
	text := fmt.Sprintf("Hi %s,\n\nYou have %d transactions and %d messages waiting for review.\n\n%s\n\nOpen your review inbox: %s\n\nThis list reflects your inbox when the email was prepared. Manage reminders in your Spendora settings.", name, len(items), messages, strings.Join(items, "\n"), reviewURL)
	if test {
		text = "This is a test email showing your review inbox now; it does not test your scheduled reminder.\n\n" + text
		if len(items) == 0 && messages == 0 {
			text += "\n\nThere is nothing waiting for review right now. Scheduled reminders are only sent when items need review."
		}
	}
	return text, html.String(), nil
}
