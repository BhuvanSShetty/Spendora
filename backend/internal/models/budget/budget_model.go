package budget

type Budget struct {
	CategoryID string `json:"category_id"`
	Month      string `json:"month"`
	LimitMinor int64  `json:"limit_minor,string"`
	Version    int64  `json:"version"`
}
