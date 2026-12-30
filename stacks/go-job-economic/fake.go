package main

import (
	"encoding/json"
	"io"
	"net/http"
	"strconv"
	"strings"
	"sync"
	"time"
)

// fakeEconomic is the offline transport for both the sample and the tests.
// A slice deliberately allows duplicates after a key expires.
type fakeEconomic struct {
	mu       sync.Mutex
	invoices []entry
	posts    int
}

type entry struct {
	invoice

	key    string
	at     time.Time
	booked bool
}

func reply(code int, body string) *http.Response {
	return &http.Response{
		StatusCode: code,
		Header:     make(http.Header),
		Body:       io.NopCloser(strings.NewReader(body)),
	}
}

func (f *fakeEconomic) RoundTrip(req *http.Request) (*http.Response, error) {
	f.mu.Lock()
	defer f.mu.Unlock()

	if req.Method == http.MethodPost && req.URL.String() == drafts {
		f.posts++

		return f.create(req), nil
	}

	if req.Method != http.MethodGet {
		return reply(http.StatusMethodNotAllowed, "{}"), nil
	}

	return f.read(req), nil
}

func (f *fakeEconomic) read(req *http.Request) *http.Response {
	switch "https://" + req.Host + req.URL.Path {
	case rest + "/self":
		return reply(
			http.StatusOK,
			`{"agreementNumber":12345,"agreementType":{"name":"denmark"},"settings":{"baseCurrency":"DKK"}}`,
		)
	case rest + "/customers/42":
		return reply(
			http.StatusOK,
			`{"customerNumber":42,"name":"Pretend Moon Shop","address":"Imaginary Lane",
            "country":"DK","currency":"DKK","layout":{"layoutNumber":4},
            "paymentTerms":{"paymentTermsNumber":2},"vatZone":{"vatZoneNumber":1}}`,
		)
	case products + "/products/SAMPLE":
		return reply(
			http.StatusOK,
			`{"productNumber":"SAMPLE","productGroupId":7,"isAccessible":true}`,
		)
	case products + "/productgroups/7":
		return reply(http.StatusOK, `{"id":7,"domesticAccountId":1010}`)
	case accounts + "/Accounts/1010":
		return reply(http.StatusOK, `{"number":1010,"vatCode":"U25"}`)
	case rest + "/vat-accounts":
		return reply(
			http.StatusOK,
			`{"collection":[{"vatCode":"U25","ratePercentage":25.0}],"pagination":{}}`,
		)
	case drafts, booked:
		return f.list(req)
	default:
		return reply(http.StatusNotFound, `{"httpStatusCode":404,"message":"Not found"}`)
	}
}

func (f *fakeEconomic) list(req *http.Request) *http.Response {
	matches := []invoice{}

	for _, saved := range f.invoices {
		if saved.booked == (req.URL.Path == "/invoices/booked") &&
			req.URL.Query().Get("filter") == "references.other$eq:"+saved.References.Other {
			matches = append(matches, saved.invoice)
		}
	}

	data, err := json.Marshal(matches)
	if err != nil {
		return reply(http.StatusInternalServerError, "{}")
	}

	return reply(http.StatusOK, `{"pagination":{},"collection":`+string(data)+"}")
}

func (f *fakeEconomic) create(req *http.Request) *http.Response {
	defer func() { _ = req.Body.Close() }()

	key := req.Header.Get("Idempotency-Key")
	for idx, saved := range f.invoices {
		if key != "" && saved.key == key && time.Since(saved.at) < time.Hour {
			return f.created(idx, true)
		}
	}

	var data draft
	if json.NewDecoder(req.Body).Decode(&data) != nil || !data.valid() {
		return reply(http.StatusBadRequest, `{"httpStatusCode":400,"message":"Validation error."}`)
	}

	net := data.subtotal()
	if net <= 0 {
		return reply(http.StatusBadRequest, `{"httpStatusCode":400,"message":"Invalid line."}`)
	}

	const divisor = 4

	vat := (net + divisor/2) / divisor
	saved := invoice{
		References: data.References,
		Customer:   data.Customer,
		Currency:   data.Currency,
		Net:        money(net),
		VAT:        money(vat),
		Gross:      money(net + vat),
	}
	f.invoices = append(f.invoices, entry{invoice: saved, key: key, at: time.Now()})

	return f.created(len(f.invoices)-1, false)
}

func (data draft) valid() bool {
	const customerNumber = 42

	return data.Recipient.Name != "" && data.Layout.Number >= 1 && data.PaymentTerms.Number >= 1 &&
		data.Recipient.VATZone.Number == 1 && data.Customer.Number == customerNumber && len(data.Lines) > 0
}

func (data draft) subtotal() int64 {
	var net int64

	for _, item := range data.Lines {
		price, err := strconv.ParseInt(
			strings.Replace(string(item.UnitNetPrice), ".", "", 1),
			10,
			64,
		)
		if err != nil || item.Product.Number != "SAMPLE" || item.Description == "" ||
			item.Quantity < 1 {
			return 0
		}

		net += price * item.Quantity
	}

	return net
}

func (f *fakeEconomic) created(idx int, cached bool) *http.Response {
	data, err := json.Marshal(f.invoices[idx].invoice)
	if err != nil {
		return reply(http.StatusInternalServerError, "{}")
	}

	response := reply(http.StatusCreated, string(data))
	response.Header.Set("Location", drafts+"/"+strconv.Itoa(idx+1))

	if cached {
		response.Header.Set("X-Resultfromcache", "true")
	}

	return response
}
