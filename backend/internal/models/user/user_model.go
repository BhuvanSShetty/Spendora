package user

type User struct {
	ID             string `json:"id"`
	Email          string `json:"email,omitempty"`
	DisplayName    string `json:"display_name"`
	Timezone       string `json:"timezone"`
	PhotoVersion   int64  `json:"photo_version"`
	GmailConnected bool   `json:"gmail_connected"`
}
