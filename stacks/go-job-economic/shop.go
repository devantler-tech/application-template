package main

import (
	"context"
	"math"
	"time"
)

// Read orders for one agreement. Keep numbers unique across all its shops,
// including after a draft has been booked.
type shop interface {
	orders(ctx context.Context) ([]order, error)
}

type order struct {
	number, agreement, customer      int
	date, country, currency, product string
	lines                            []line
	grossOre                         int64
}

type line struct {
	description          string
	quantity, unitNetOre int64
	vatPercent           int
}

const (
	kroner      = "DKK"
	danishVAT   = 25
	orePerKrone = 100
	quarter     = 4
)

// Replace this reader for real orders. Keep the offline sample for tests.
func connectedShop() sampleShop { return sampleShop{} }

type sampleShop struct{}

func (sampleShop) orders(context.Context) ([]order, error) {
	const (
		sampleNumber, sampleAgreement, sampleCustomer = 1001, 12345, 42
		units, unitPrice, total                       = 2, 1001, 2503
	)

	return []order{
		{
			number:    sampleNumber,
			agreement: sampleAgreement,
			customer:  sampleCustomer,
			product:   "SAMPLE",
			date:      time.Now().UTC().Format(time.DateOnly),
			country:   "DK",
			currency:  kroner,
			lines: []line{
				{
					description: "Pretend moon delivery",
					quantity:    units,
					unitNetOre:  unitPrice,
					vatPercent:  danishVAT,
				},
			},
			grossOre: total,
		},
	}, nil
}

// One product and VAT code per order. Round once on the subtotal, half up.
func (o order) validate() (int64, outcome) {
	_, err := time.Parse(time.DateOnly, o.date)
	switch {
	case o.number <= 0 || o.customer <= 0 || err != nil || len(o.lines) == 0:
		return 0, "check order number, customer, date and lines"
	case o.country != "DK":
		return 0, "only Denmark is supported"
	case o.currency != kroner:
		return 0, "only DKK is supported"
	}

	return o.total()
}

func (o order) total() (int64, outcome) {
	var net int64

	for _, item := range o.lines {
		if item.vatPercent != danishVAT {
			return 0, "only Danish 25% VAT is supported"
		}

		if item.description == "" || item.quantity <= 0 || item.unitNetOre <= 0 ||
			item.unitNetOre > (math.MaxInt64-net)/item.quantity {
			return 0, "invalid or oversized line"
		}

		net += item.quantity * item.unitNetOre
	}

	vat := net/quarter + (net%quarter+quarter/2)/quarter
	if o.grossOre <= 0 || o.grossOre-net != vat {
		return 0, "lines and VAT do not match total"
	}

	return net, ""
}
