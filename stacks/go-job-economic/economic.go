package main

import (
	"bytes"
	"context"
	"encoding/json"
	"io"
	"net/http"
	"net/url"
	"strconv"
	"time"
)

const (
	rest         = "https://restapi.e-conomic.com"
	products     = "https://apis.e-conomic.com/productsapi/v2.1.0"
	accounts     = "https://apis.e-conomic.com/accountsapi/v7.0.1"
	drafts       = rest + "/invoices/drafts"
	booked       = rest + "/invoices/booked"
	maxResponse  = 2 << 20
	requestLimit = 15 * time.Second
	maxRetries   = 2
	maxSeconds   = 30
	maxPages     = 100
)

type client struct {
	http       *http.Client
	app, grant string
	wait       func(context.Context, time.Duration) bool
}

func newClient(app, grant string) client {
	return client{
		app:   app,
		grant: grant,
		http: &http.Client{
			Timeout: requestLimit,
			CheckRedirect: func(*http.Request, []*http.Request) error {
				return http.ErrUseLastResponse
			},
		},
		wait: func(ctx context.Context, d time.Duration) bool {
			select {
			case <-ctx.Done():
				return false
			case <-time.After(d):
				return true
			}
		},
	}
}

func (c client) get(ctx context.Context, address string, out any) outcome {
	return c.request(ctx, address, nil, out)
}

// Only a definite rejection (429) is safe to repeat here. A missing reply
// to POST goes back to create for a fresh lookup, never a blind retry.
func (c client) request(ctx context.Context, address string, post *draft, out any) outcome {
	for attempt := 0; ; attempt++ {
		req := buildRequest(ctx, address, post)
		if req == nil {
			return unavailable
		}

		req.Header.Set("X-Appsecrettoken", c.app)
		req.Header.Set("X-Agreementgranttoken", c.grant)
		req.Header.Set("Content-Type", "application/json")

		response, err := c.http.Do(req)
		if err != nil {
			return unavailable
		}

		if response.StatusCode != http.StatusTooManyRequests {
			return decode(response, out, post != nil)
		}

		_ = response.Body.Close()

		if attempt >= maxRetries || !c.retry(ctx, response.Header.Get("Retry-After"), attempt) {
			return limited
		}
	}
}

func (c client) retry(ctx context.Context, header string, attempt int) bool {
	seconds := 1 << attempt

	if header != "" {
		value, err := strconv.Atoi(header)
		if err != nil || value < 0 || value > maxSeconds {
			return false
		}

		seconds = value
	}

	return c.wait(ctx, time.Duration(seconds)*time.Second)
}

func buildRequest(ctx context.Context, address string, post *draft) *http.Request {
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, address, nil)
	if err != nil {
		return nil
	}

	if post != nil {
		body, err := json.Marshal(post)
		if err != nil || address != drafts {
			return nil
		}

		req.Method = http.MethodPost
		req.Header.Set("Idempotency-Key", post.key)
		// Do not set GetBody. Go may replay rewindable keyed POSTs.
		req.Body = io.NopCloser(bytes.NewReader(body))
		req.ContentLength = int64(len(body))
	}

	return req
}

func decode(response *http.Response, out any, write bool) outcome {
	defer func() { _ = response.Body.Close() }()

	switch response.StatusCode {
	case http.StatusUnauthorized, http.StatusForbidden:
		return denied
	case http.StatusNotFound:
		return missing
	case http.StatusBadRequest:
		return "request rejected by e-conomic"
	}

	expected := http.StatusOK
	if write {
		expected = http.StatusCreated
	}

	if response.StatusCode != expected {
		return unavailable
	}

	if !readJSON(response.Body, out) {
		return unavailable
	}

	if write && response.Header.Get("X-Resultfromcache") == "true" {
		return existing
	}

	return ""
}

func readJSON(r io.Reader, out any) bool {
	body, err := io.ReadAll(io.LimitReader(r, maxResponse+1))

	return err == nil && len(body) <= maxResponse && json.Unmarshal(body, out) == nil
}

// Keep the host, path and filter fixed. Never forward keys to a page link.
func readPage[T any](
	ctx context.Context,
	api client,
	endpoint, filter string,
	page int,
) ([]T, bool, outcome) {
	if page >= maxPages {
		return nil, false, unavailable
	}

	address := endpoint + "?skippages=" + strconv.Itoa(page)
	if filter != "" {
		address += "&filter=" + url.QueryEscape(filter)
	}

	var list struct {
		Collection []T
		Pagination *struct {
			NextPage string
			Results  int
		}
	}
	if issue := api.get(ctx, address, &list); issue != "" {
		return nil, false, issue
	}

	if list.Collection == nil || list.Pagination == nil {
		return nil, false, unavailable
	}

	more := list.Pagination.NextPage != ""
	if !more && len(list.Collection) == 0 && list.Pagination.Results > 0 {
		return nil, false, unavailable
	}

	return list.Collection, more, ""
}
