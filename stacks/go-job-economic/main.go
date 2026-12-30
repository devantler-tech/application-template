// Package main turns Danish shop orders into e-conomic draft invoices.
package main

import (
	"context"
	"log/slog"
	"os"
	"strings"
	"time"
)

const (
	appKey   = "ECONOMIC_APP_SECRET_TOKEN"
	grantKey = "ECONOMIC_AGREEMENT_GRANT_TOKEN"
	runLimit = 20 * time.Minute
)

// Outcomes contain only fixed messages. Never pass through shop or HTTP errors.
type outcome string

const (
	made        outcome = "made"
	existing    outcome = "already there"
	denied      outcome = "check keys, grant and permissions"
	unavailable outcome = "could not confirm e-conomic response"
	limited     outcome = "call limit reached"
	missing     outcome = "resource missing"
	mismatch    outcome = "check existing invoice before booking"
)

func main() {
	os.Exit(run(slog.Default(), os.Getenv(appKey), os.Getenv(grantKey)))
}

func run(log *slog.Logger, app, grant string) int {
	client := newClient(app, grant)

	var source shop

	switch {
	case app == "" && grant == "":
		log.Info("using fake e-conomic in memory")

		client.http.Transport = &fakeEconomic{}
		source = sampleShop{}
	case app == "":
		log.Error("missing " + appKey)

		return 1
	case grant == "":
		log.Error("missing " + grantKey)

		return 1
	default:
		source = connectedShop()
	}

	ctx, cancel := context.WithTimeout(context.Background(), runLimit)
	defer cancel()

	return client.batch(ctx, source, log)
}

func (c client) batch(ctx context.Context, source shop, log *slog.Logger) int {
	orders, err := source.orders(ctx)
	if err != nil {
		log.Error("could not read orders")

		return 1
	}

	number, issue := c.agreement(ctx)
	if issue != "" {
		log.Error(string(issue))

		return 1
	}

	counts := make(map[outcome]int)

	var processed int

	for _, purchase := range orders {
		result := c.process(ctx, purchase, number)
		processed++
		counts[result]++
		log.Info(string(result), "order", purchase.number)

		if result.fatal() {
			break
		}
	}

	refused := processed - counts[made] - counts[existing]
	log.Info("drafts", "made", counts[made], "existing", counts[existing], "refused", refused)

	if refused > 0 {
		return 1
	}

	return 0
}

func (c client) agreement(ctx context.Context) (int, outcome) {
	var self struct {
		AgreementNumber int
		AgreementType   struct{ Name string }
		Settings        struct{ BaseCurrency string }
	}
	if issue := c.get(ctx, rest+"/self", &self); issue != "" {
		return 0, issue
	}

	if self.AgreementNumber <= 0 || !strings.EqualFold(self.AgreementType.Name, "denmark") ||
		self.Settings.BaseCurrency != kroner {
		return 0, "expected a Danish agreement in DKK"
	}

	return self.AgreementNumber, ""
}

func (r outcome) fatal() bool { return r == denied || r == limited || r == unavailable }
