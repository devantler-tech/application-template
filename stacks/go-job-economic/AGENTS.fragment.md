# Stack

- Go, standard library. Read shop orders and create e-conomic drafts only.
- Replace the shop in `shop.go`. Keep order numbers stable. Never log customer data or keys.

## Validation

Read [Scheduled Go jobs](docs/SCHEDULED-JOBS.md) first. Run `go test -race -count=1 ./...`
and `golangci-lint run`. Run `go run .` with both keys unset for the local example.
