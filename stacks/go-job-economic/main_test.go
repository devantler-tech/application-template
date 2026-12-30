package main

import (
	"bytes"
	"io"
	"log/slog"
	"net/http"
	"strings"
	"testing"
)

const (
	fakeApp   = "pretend-app-secret"
	fakeGrant = "pretend-grant-token"
	success   = "made=1 existing=0 refused=0"
	skipped   = "made=0 existing=1 refused=0"
)

type transport func(*http.Request) (*http.Response, error)

func (fn transport) RoundTrip(req *http.Request) (*http.Response, error) {
	return fn(req)
}

func offline(handler http.RoundTripper) client {
	api := newClient(fakeApp, fakeGrant)
	api.http.Transport = handler

	return api
}

func checkBatch(t *testing.T, api client, source shop, code int, want ...string) {
	t.Helper()

	var buf bytes.Buffer

	log := testLogger(&buf)

	got := api.batch(t.Context(), source, log)
	if got != code {
		t.Errorf("exit %d, want %d", got, code)
	}

	for _, msg := range want {
		if !strings.Contains(buf.String(), msg) {
			t.Errorf("missing %q", msg)
		}
	}

	for _, private := range []string{fakeApp, fakeGrant, "Pretend", "Imaginary", "10.01", "25.03", "draft-", "2503"} {
		if strings.Contains(buf.String(), private) {
			t.Error("log exposed private data")
		}
	}
}

func TestKeys(t *testing.T) {
	t.Parallel()

	for _, test := range []struct {
		app, grant string
		code       int
		message    string
	}{
		{"", "", 0, "using fake e-conomic"},
		{fakeApp, "", 1, "missing " + grantKey},
		{"", fakeGrant, 1, "missing " + appKey},
	} {
		var buf bytes.Buffer

		log := testLogger(&buf)

		code := run(log, test.app, test.grant)

		logs := buf.String()
		if test.code == 0 && !strings.Contains(logs, success) {
			t.Error("missing fake draft")
		}

		if code != test.code || !strings.Contains(logs, test.message) ||
			strings.Contains(logs, fakeApp) || strings.Contains(logs, fakeGrant) {
			t.Error("wrong credential handling")
		}
	}
}

func TestDraft(t *testing.T) {
	t.Parallel()

	server := &fakeEconomic{}
	api := offline(transport(func(req *http.Request) (*http.Response, error) {
		if req.Header.Get("X-Appsecrettoken") != fakeApp ||
			req.Header.Get("X-Agreementgranttoken") != fakeGrant ||
			req.Header.Get("Content-Type") != "application/json" {
			t.Error("wrong request headers")
		}

		if req.Method == http.MethodGet {
			if req.Header.Get("Idempotency-Key") != "" {
				t.Error("key on GET")
			}
		} else {
			checkPost(t, req)
		}

		return server.RoundTrip(req)
	}))
	checkBatch(t, api, sampleShop{}, 0, success, "order=1001")

	if len(server.invoices) != 1 || server.invoices[0].Gross != "25.03" {
		t.Fatal("wrong draft count or total")
	}
}

func checkPost(t *testing.T, req *http.Request) {
	t.Helper()

	if req.Method != http.MethodPost ||
		req.URL.String() != "https://restapi.e-conomic.com/invoices/drafts" ||
		req.GetBody != nil ||
		req.Header.Get("Idempotency-Key") != "draft-12345-1001" {
		t.Error("unsafe write")
	}

	body, err := io.ReadAll(req.Body)
	if err != nil {
		t.Fatal("read POST")
	}

	req.Body = io.NopCloser(bytes.NewReader(body))
	for _, field := range []string{
		`"references":{"other":"1001"}`, `"layout":{"layoutNumber":4}`,
		`"vatZone":{"vatZoneNumber":1}`, `"paymentTerms":{"paymentTermsNumber":2}`,
		`"customer":{"customerNumber":42}`, `"product":{"productNumber":"SAMPLE"}`,
		`"quantity":2`, `"unitNetPrice":10.01`, `"currency":"DKK"`, `"date":"`, `"name":"Pretend Moon Shop"`,
	} {
		if !bytes.Contains(body, []byte(field)) {
			t.Error("wrong draft payload")
		}
	}

	if bytes.Contains(body, []byte("Amount")) {
		t.Error("sent calculated amount")
	}
}

func TestLostReply(t *testing.T) {
	t.Parallel()

	server := &fakeEconomic{}
	api := answerWrites(server, func() (*http.Response, error) { return nil, io.ErrUnexpectedEOF })
	checkBatch(t, api, sampleShop{}, 0, skipped)

	if server.posts != 1 || len(server.invoices) != 1 {
		t.Fatal("retried a committed write")
	}
}

// answerWrites stores every draft, then replaces what the job hears about it.
func answerWrites(server *fakeEconomic, answer func() (*http.Response, error)) client {
	return offline(transport(func(req *http.Request) (*http.Response, error) {
		response, err := server.RoundTrip(req)
		if req.Method == http.MethodPost {
			_ = response.Body.Close()

			return answer()
		}

		return response, err
	}))
}

func testLogger(buffer io.Writer) *slog.Logger {
	// Timestamps can contain the same digits as a price.
	return slog.New(slog.NewTextHandler(buffer, &slog.HandlerOptions{
		ReplaceAttr: func(_ []string, attr slog.Attr) slog.Attr {
			if attr.Key == slog.TimeKey {
				return slog.Attr{}
			}

			return attr
		},
	}))
}
