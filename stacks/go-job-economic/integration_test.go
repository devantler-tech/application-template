package main

import (
	"context"
	"errors"
	"math"
	"net/http"
	"slices"
	"sync"
	"testing"
	"time"
)

const (
	draftPath = "/invoices/drafts"
	rejected  = "made=0 existing=0 refused=1"
)

type orders []order

func (batch orders) orders(context.Context) ([]order, error) { return batch, nil }

func sample(t *testing.T, number int) order {
	t.Helper()

	batch, err := sampleShop{}.orders(t.Context())
	if err != nil {
		t.Fatal("sample failed")
	}

	purchase := batch[0]
	purchase.number = number

	return purchase
}

func TestRerun(t *testing.T) {
	t.Parallel()

	for _, state := range []string{"draft", "booked", "page"} {
		t.Run(state, func(t *testing.T) {
			t.Parallel()

			server := &fakeEconomic{}
			checkBatch(t, offline(server), sampleShop{}, 0, success)
			server.invoices[0].at = time.Now().Add(-2 * time.Hour)
			server.invoices[0].booked = state == "booked"
			api := offline(transport(func(req *http.Request) (*http.Response, error) {
				if state == "page" && req.URL.Path == draftPath &&
					req.Method == http.MethodGet &&
					req.URL.Query().Get("skippages") == "0" {
					return reply(
						http.StatusOK,
						`{"collection":[],"pagination":{"results":1,"nextPage":"`+drafts+
							`?filter=references.other%24eq%3A1001&skippages=1"}}`,
					), nil
				}

				return server.RoundTrip(req)
			}))
			checkBatch(t, api, sampleShop{}, 0, skipped)

			if server.posts != 1 || len(server.invoices) != 1 {
				t.Fatalf(
					"after key expiry: %d writes, %d invoices",
					server.posts,
					len(server.invoices),
				)
			}
		})
	}
}

func TestRefusals(t *testing.T) {
	t.Parallel()

	for _, test := range []struct {
		name, reason string
		change       func(*order)
	}{
		{"country", "only Denmark", func(o *order) { o.country = "SE" }},
		{"currency", "only DKK", func(o *order) { o.currency = "EUR" }},
		{"rate", "25% VAT", func(o *order) { o.lines[0].vatPercent = 20 }},
		{"total", "do not match", func(o *order) { o.grossOre++ }},
		{"overflow", "oversized", func(o *order) { o.lines[0].unitNetOre = math.MaxInt64 }},
		{"negative", "invalid", func(o *order) { o.lines[0].quantity = -1 }},
		{"missing", "customer not found", func(o *order) { o.customer = 99 }},
		{"agreement", "wrong agreement", func(o *order) { o.agreement++ }},
	} {
		t.Run(test.name, func(t *testing.T) {
			t.Parallel()

			server := &fakeEconomic{}
			source := orders{sample(t, 1), sample(t, 2), sample(t, 3)}
			test.change(&source[1])
			checkBatch(
				t,
				offline(server),
				source,
				1,
				"made=2 existing=0 refused=1",
				test.reason,
				"order=2",
			)

			if server.posts != 2 || len(server.invoices) != 2 ||
				server.invoices[1].References.Other != "3" {
				t.Fatal("wrong writes")
			}
		})
	}
}

func TestRounding(t *testing.T) {
	t.Parallel()
	first := sample(t, 1)
	item := line{description: "Imaginary dust", quantity: 1, unitNetOre: 1, vatPercent: 25}
	first.lines = []line{item, item}
	first.grossOre = 3
	second := sample(t, 2)
	second.lines = []line{item}
	second.grossOre = 1
	server := &fakeEconomic{}
	checkBatch(t, offline(server), orders{first, second}, 0, "made=2 existing=0 refused=0")

	if len(server.invoices) != 2 || server.invoices[0].VAT != "0.01" ||
		server.invoices[1].VAT != "0.00" {
		t.Fatal("round VAT half up once on total")
	}
}

// Both runs see empty lists before either can POST.
func TestOverlap(t *testing.T) {
	t.Parallel()

	server := &fakeEconomic{}

	var ready sync.WaitGroup
	ready.Add(2)

	handler := transport(func(req *http.Request) (*http.Response, error) {
		if req.Method == http.MethodPost {
			ready.Done()
			ready.Wait()
		}

		return server.RoundTrip(req)
	})

	var runs sync.WaitGroup

	results := make(chan outcome, 2)
	purchase := sample(t, 1001)

	for range 2 {
		runs.Go(func() {
			results <- offline(handler).process(t.Context(), purchase, purchase.agreement)
		})
	}

	runs.Wait()

	got := []outcome{<-results, <-results}
	if server.posts != 2 || len(server.invoices) != 1 || !slices.Contains(got, made) ||
		!slices.Contains(got, existing) {
		t.Errorf("want one creation and a cached reply, invoice count %d", len(server.invoices))
	}
}

func TestRateLimit(t *testing.T) {
	t.Parallel()

	for _, test := range []struct {
		name, after string
		limits      int
		waits       []time.Duration
		code        int
		summary     string
	}{
		{"retry", "7", 1, []time.Duration{7 * time.Second}, 0, success},
		{"fallback", "", 2, []time.Duration{time.Second, 2 * time.Second}, 0, success},
		{"repeated", "5", 4, []time.Duration{5 * time.Second, 5 * time.Second}, 1, rejected},
		{"tooLong", "31", 1, nil, 1, rejected},
		{"invalid", "9999999999999999999999999", 1, nil, 1, rejected},
	} {
		t.Run(test.name, func(t *testing.T) {
			t.Parallel()

			server := &fakeEconomic{}
			attempts := 0
			api := offline(transport(func(req *http.Request) (*http.Response, error) {
				if req.Method == http.MethodPost {
					attempts++
					if attempts <= test.limits {
						_ = req.Body.Close()
						limited := reply(http.StatusTooManyRequests, `{"httpStatusCode":429}`)
						limited.Header.Set("X-Ratelimiting", "0/10")
						limited.Header.Set("X-Callcost", "1")

						if test.after != "" {
							limited.Header.Set("Retry-After", test.after)
						}

						return limited, nil
					}
				}

				return server.RoundTrip(req)
			}))

			var delays []time.Duration

			api.wait = func(_ context.Context, delay time.Duration) bool {
				delays = append(delays, delay)

				return true
			}
			checkBatch(t, api, sampleShop{}, test.code, test.summary)

			if !slices.Equal(delays, test.waits) || attempts != len(test.waits)+1 ||
				len(server.invoices) != 1-test.code {
				t.Errorf("wrong retry behavior, attempts %d waits %v", attempts, delays)
			}
		})
	}
}

func TestAccess(t *testing.T) {
	t.Parallel()

	for _, status := range []int{http.StatusUnauthorized, http.StatusForbidden} {
		calls := 0
		api := offline(transport(func(_ *http.Request) (*http.Response, error) {
			calls++

			return reply(
				status,
				`{"message":"Pretend Moon Shop 10.01 pretend-app-secret","errorCode":"E02250"}`,
			), nil
		}))
		checkBatch(t, api, sampleShop{}, 1, "check keys")

		if calls != 1 {
			t.Error("retried denied request")
		}
	}
}

func TestFailedReads(t *testing.T) {
	t.Parallel()

	for _, test := range []struct {
		name, path, body string
		status           int
	}{
		{"broken", "/invoices/booked", `{"pagination":{}}`, http.StatusOK},
		{"unavailable", draftPath, "{}", http.StatusInternalServerError},
		{"filter", draftPath, `{"collection":[{"references":{"other":"9"}}],"pagination":{}}`, http.StatusOK},
		{"inconsistent", draftPath, `{"collection":[],"pagination":{"results":1}}`, http.StatusOK},
		{"barred", "/customers/42", `{"customerNumber":42,"currency":"DKK","country":"DK","name":"Pretend",
        "barred":true,"layout":{"layoutNumber":4},
        "paymentTerms":{"paymentTermsNumber":2},"vatZone":{"vatZoneNumber":1}}`, http.StatusOK},
		{
			"productRate", "/vat-accounts",
			`{"collection":[{"vatCode":"U25","ratePercentage":20}],"pagination":{}}`, http.StatusOK,
		},
		{"customer", "/customers/42", `{"customerNumber":42,"currency":"DKK","country":"DK","name":"Pretend",
        "layout":{"layoutNumber":4},
        "paymentTerms":{"paymentTermsNumber":2},"vatZone":{"vatZoneNumber":2}}`, http.StatusOK},
		{"redirect", draftPath, "{}", http.StatusFound},
	} {
		t.Run(test.name, func(t *testing.T) {
			t.Parallel()

			server := &fakeEconomic{}
			api := offline(transport(func(req *http.Request) (*http.Response, error) {
				if req.URL.Host == "example.invalid" {
					t.Error("followed redirect")
				}

				if req.URL.Path == test.path && req.Method == http.MethodGet {
					response := reply(test.status, test.body)
					response.Header.Set("Location", "https://example.invalid/")

					return response, nil
				}

				return server.RoundTrip(req)
			}))
			checkBatch(t, api, sampleShop{}, 1, rejected)

			if server.posts != 0 {
				t.Fatal("wrote despite unsafe read")
			}
		})
	}
}

func TestValidationError(t *testing.T) {
	t.Parallel()

	server := &fakeEconomic{}
	api := offline(transport(func(req *http.Request) (*http.Response, error) {
		if req.Header.Get("Idempotency-Key") == "draft-12345-2" {
			_ = req.Body.Close()

			return reply(
				http.StatusBadRequest,
				`{"httpStatusCode":400,"message":"Validation error.",
            "errors":{"customer":{"errors":[{"errorCode":"E06000","value":"Imaginary Lane 25.03"}]}}}`,
			), nil
		}

		return server.RoundTrip(req)
	}))
	checkBatch(
		t,
		api,
		orders{sample(t, 1), sample(t, 2), sample(t, 3)},
		1,
		"made=2 existing=0 refused=1",
		"request rejected",
	)

	if len(server.invoices) != 2 {
		t.Fatal("wrong number of drafts")
	}
}

func TestWrongTotal(t *testing.T) {
	t.Parallel()

	for _, field := range []string{"net", "vat", "gross"} {
		t.Run(field, func(t *testing.T) {
			t.Parallel()

			server := &fakeEconomic{}

			api := offline(transport(func(req *http.Request) (*http.Response, error) {
				response, err := server.RoundTrip(req)
				if req.Method == http.MethodPost {
					_ = response.Body.Close()
					saved := &server.invoices[0]

					switch field {
					case "net":
						saved.Net = "20.03"
					case "vat":
						saved.VAT = "5.02"
					case "gross":
						saved.Gross = "25.04"
					}

					response = server.created(0, false)
				}

				return response, err
			}))
			for range 2 {
				checkBatch(t, api, sampleShop{}, 1, rejected, "check existing invoice")
			}

			if server.posts != 1 {
				t.Error("reposted an inconsistent draft")
			}
		})
	}
}

type unavailableShop struct{}

func (unavailableShop) orders(context.Context) ([]order, error) {
	return nil, errShop
}

var errShop = errors.New("failure at Pretend Moon Shop: Imaginary Lane 25.03")

func TestShopError(t *testing.T) {
	t.Parallel()
	checkBatch(t, offline(&fakeEconomic{}), unavailableShop{}, 1, "could not read orders")
}

func TestUnknownWrite(t *testing.T) {
	t.Parallel()

	server := &fakeEconomic{}
	writes, searches := 0, 0
	api := offline(transport(func(req *http.Request) (*http.Response, error) {
		if req.Method == http.MethodPost {
			writes++
			_ = req.Body.Close()

			return reply(http.StatusInternalServerError, `{"message":"Pretend"}`), nil
		}

		if req.URL.Path == draftPath || req.URL.Path == "/invoices/booked" {
			searches++
		}

		return server.RoundTrip(req)
	}))
	checkBatch(t, api, orders{sample(t, 1), sample(t, 2)}, 1, rejected, "could not confirm")

	if writes != 1 || searches != 4 {
		t.Errorf("unknown write: %d writes, %d searches", writes, searches)
	}
}

func TestVATPages(t *testing.T) {
	t.Parallel()

	server := &fakeEconomic{}
	api := offline(transport(func(req *http.Request) (*http.Response, error) {
		if req.URL.Path == "/vat-accounts" && req.URL.Query().Get("skippages") == "0" {
			return reply(http.StatusOK, `{"collection":[{"vatCode":"U0","ratePercentage":0}],
         "pagination":{"nextPage":"https://restapi.e-conomic.com/vat-accounts?skippages=1"}}`), nil
		}

		return server.RoundTrip(req)
	}))
	checkBatch(t, api, sampleShop{}, 0, success)

	if server.posts != 1 {
		t.Error("expected one draft")
	}
}

func TestPageLimit(t *testing.T) {
	t.Parallel()

	server := &fakeEconomic{}
	pages := 0
	api := offline(transport(func(req *http.Request) (*http.Response, error) {
		if req.URL.Path == draftPath && req.Method == http.MethodGet {
			pages++
			if pages > maxPages {
				t.Fatal("paging did not stop")
			}

			return reply(
				http.StatusOK,
				`{"collection":[],"pagination":{"nextPage":"https://example.invalid"}}`,
			), nil
		}

		return server.RoundTrip(req)
	}))
	checkBatch(t, api, sampleShop{}, 1, rejected)

	if server.posts != 0 || pages != maxPages {
		t.Error("unsafe page handling")
	}
}
