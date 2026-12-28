// Package main transfers a batch of records and exits.
package main

import (
	"fmt"
	"log/slog"
	"os"
	"slices"
)

type record struct {
	id   string
	name string
}

type memoryDestination struct {
	records []record
}

func (destination *memoryDestination) put(item record) error {
	if slices.ContainsFunc(destination.records, func(existing record) bool {
		return existing.id == item.id
	}) {
		return nil
	}

	destination.records = append(destination.records, item)

	return nil
}

func transfer(records []record, put func(record) error) error {
	for _, item := range records {
		err := put(item)
		if err != nil {
			return fmt.Errorf("write record %q: %w", item.id, err)
		}
	}

	return nil
}

func main() {
	source := []record{{id: "demo-1", name: "Example record"}}
	destination := memoryDestination{}

	err := transfer(source, destination.put)
	if err != nil {
		slog.Error("transfer failed", "error", err)
		os.Exit(1)
	}

	slog.Info("transfer complete", "records", len(destination.records))
}
