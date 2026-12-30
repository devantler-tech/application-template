package main

import (
	"context"
	"encoding/json"
	"fmt"
	"regexp"
	"slices"
	"strconv"
	"strings"
)

type customerID struct {
	Number int `json:"customerNumber"`
}
type layout struct {
	Number int `json:"layoutNumber"`
}
type terms struct {
	Number int `json:"paymentTermsNumber"`
}
type zone struct {
	Number int `json:"vatZoneNumber"`
}

type recipient struct {
	Name    string `json:"name"`
	Country string `json:"country"`
	Address string `json:"address,omitempty"`
	Zip     string `json:"zip,omitempty"`
	City    string `json:"city,omitempty"`
	VATZone zone   `json:"vatZone"`
}

type customer struct {
	customerID
	recipient

	Currency     string
	Barred       bool
	Layout       layout
	PaymentTerms terms
}

type reference struct {
	Other string `json:"other"`
}
type product struct {
	Number string `json:"productNumber"`
}
type invoiceLine struct {
	Description  string      `json:"description"`
	Product      product     `json:"product"`
	Quantity     int64       `json:"quantity"`
	UnitNetPrice json.Number `json:"unitNetPrice"`
}
type draft struct {
	key          string
	Date         string        `json:"date"`
	Currency     string        `json:"currency"`
	Customer     customerID    `json:"customer"`
	Recipient    recipient     `json:"recipient"`
	Layout       layout        `json:"layout"`
	PaymentTerms terms         `json:"paymentTerms"`
	References   reference     `json:"references"`
	Lines        []invoiceLine `json:"lines"`
}

// These amounts are calculated by e-conomic. Never send them on POST.
type invoice struct {
	References reference   `json:"references"`
	Customer   customerID  `json:"customer"`
	Currency   string      `json:"currency"`
	Net        json.Number `json:"netAmount"`
	VAT        json.Number `json:"vatAmount"`
	Gross      json.Number `json:"grossAmount"`
}

func money(ore int64) json.Number {
	return json.Number(fmt.Sprintf("%d.%02d", ore/orePerKrone, ore%orePerKrone))
}

// Accept insignificant trailing decimal zeroes, never a fraction of an øre.
func equals(amount json.Number, ore int64) bool {
	whole, fraction, _ := strings.Cut(string(amount), ".")
	fraction += "00"

	return strings.Trim(fraction[2:], "0") == "" && whole+"."+fraction[:2] == string(money(ore))
}

func (i invoice) check(purchase order, net int64) outcome {
	if i.References.Other != strconv.Itoa(purchase.number) || i.Currency != purchase.currency ||
		i.Customer.Number != purchase.customer ||
		!equals(i.Net, net) ||
		!equals(i.VAT, purchase.grossOre-net) ||
		!equals(i.Gross, purchase.grossOre) {
		return mismatch
	}

	return existing
}

func (c client) lookup(ctx context.Context, purchase order, net int64) outcome {
	// Check drafts first. Booking moves the invoice from drafts to booked.
	for _, endpoint := range []string{drafts, booked} {
		if result := c.search(ctx, endpoint, purchase, net); result != "" {
			return result
		}
	}

	return ""
}

func (c client) search(ctx context.Context, endpoint string, purchase order, net int64) outcome {
	number := strconv.Itoa(purchase.number)
	filter := "references.other$eq:" + number
	unexpected := false

	for page := 0; ; page++ {
		items, more, issue := readPage[invoice](ctx, c, endpoint, filter, page)
		if issue != "" {
			return issue
		}

		for _, item := range items {
			if item.References.Other == number {
				return item.check(purchase, net)
			}

			unexpected = true
		}

		if !more {
			// A broken filter cannot establish that the invoice is absent.
			if unexpected {
				return unavailable
			}

			return ""
		}
	}
}

func (c client) process(ctx context.Context, purchase order, agreement int) outcome {
	net, issue := purchase.validate()
	if issue != "" {
		return issue
	}

	if purchase.agreement != agreement {
		return "wrong agreement"
	}

	if found := c.lookup(ctx, purchase, net); found != "" {
		return found
	}

	buyer, issue := c.buyer(ctx, purchase)
	if issue != "" {
		return issue
	}

	if issue := c.checkVAT(ctx, purchase.product); issue != "" {
		return issue
	}

	return c.create(ctx, purchase, net, buyer)
}

func (c client) buyer(ctx context.Context, purchase order) (customer, outcome) {
	var buyer customer

	issue := c.get(ctx, rest+"/customers/"+strconv.Itoa(purchase.customer), &buyer)
	if issue == missing {
		return buyer, "customer not found"
	}

	if issue != "" {
		return buyer, issue
	}

	if !buyer.accepts(purchase) {
		return buyer, "check Danish customer, DKK, domestic VAT, layout and terms"
	}

	return buyer, ""
}

func (buyer customer) accepts(purchase order) bool {
	domestic := slices.Contains([]string{"DK", "Denmark", "Danmark"}, buyer.Country)

	return domestic && !buyer.Barred && buyer.Number == purchase.customer &&
		buyer.Currency == purchase.currency &&
		buyer.VATZone.Number == 1 &&
		buyer.Name != "" &&
		buyer.Layout.Number > 0 &&
		buyer.PaymentTerms.Number > 0
}

func (c client) create(ctx context.Context, purchase order, net int64, buyer customer) outcome {
	payload := draft{
		key:          fmt.Sprintf("draft-%d-%d", purchase.agreement, purchase.number),
		Customer:     buyer.customerID,
		Recipient:    buyer.recipient,
		Layout:       buyer.Layout,
		PaymentTerms: buyer.PaymentTerms,
		Date:         purchase.date,
		Currency:     purchase.currency,
		References:   reference{Other: strconv.Itoa(purchase.number)},
	}
	for _, item := range purchase.lines {
		payload.Lines = append(payload.Lines, invoiceLine{
			Description: item.description,
			Product: product{
				Number: purchase.product,
			},
			Quantity:     item.quantity,
			UnitNetPrice: money(item.unitNetOre),
		})
	}

	var saved invoice

	result := c.request(ctx, drafts, &payload, &saved)
	if result == unavailable {
		if found := c.lookup(ctx, purchase, net); found != "" {
			return found
		}

		return unavailable
	}

	if result != "" && result != existing {
		return result
	}

	if saved.check(purchase, net) != existing {
		return mismatch
	}

	if result == existing {
		return existing
	}

	return made
}

// e-conomic derives VAT from the product group and the recipient's zone.
const invalidVAT = "check product and domestic 25% VAT setup"

var validProduct = regexp.MustCompile(`^[A-Za-z0-9_-]{1,25}$`)

func (c client) checkVAT(ctx context.Context, sku string) outcome {
	if !validProduct.MatchString(sku) {
		return invalidVAT
	}

	var item struct {
		ProductGroupID int
		IsAccessible   bool
	}
	if issue := c.get(ctx, products+"/products/"+sku, &item); issue != "" {
		return issue
	}

	if !item.IsAccessible || item.ProductGroupID <= 0 {
		return invalidVAT
	}

	var group struct{ DomesticAccountID int }

	address := products + "/productgroups/" + strconv.Itoa(item.ProductGroupID)
	if issue := c.get(ctx, address, &group); issue != "" {
		return issue
	}

	var account struct {
		VATCode  string
		IsBarred bool
	}

	address = accounts + "/Accounts/" + strconv.Itoa(group.DomesticAccountID)
	if issue := c.get(ctx, address, &account); issue != "" {
		return issue
	}

	if account.IsBarred || account.VATCode == "" {
		return invalidVAT
	}

	return c.checkRate(ctx, account.VATCode)
}

// VAT accounts have no documented filter. Match the code locally.
func (c client) checkRate(ctx context.Context, code string) outcome {
	type vatAccount struct {
		VATCode        string
		RatePercentage json.Number
		Barred         bool
	}

	for page := 0; ; page++ {
		items, more, issue := readPage[vatAccount](ctx, c, rest+"/vat-accounts", "", page)
		if issue != "" {
			return issue
		}

		for _, vat := range items {
			if vat.VATCode == code && !vat.Barred &&
				equals(vat.RatePercentage, danishVAT*orePerKrone) {
				return ""
			}
		}

		if !more {
			return invalidVAT
		}
	}
}
