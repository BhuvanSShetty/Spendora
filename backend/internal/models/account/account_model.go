package account

type Account struct {
	ID              string `json:"id"`
	Name            string `json:"name"`
	Kind            string `json:"kind"`
	MaskedReference string `json:"masked_reference"`
}
