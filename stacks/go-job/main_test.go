package main

import (
	"errors"
	"slices"
	"testing"
)

const firstRecordID = "demo-1"

var errDestinationUnavailable = errors.New("destination temporarily unavailable")

func TestTransfer(t *testing.T) {
	t.Parallel()

	item := record{id: firstRecordID, name: "Example record"}
	destination := memoryDestination{}

	err := transfer([]record{item}, destination.put)
	if err != nil {
		t.Fatalf("transfer: %v", err)
	}

	if !slices.Equal(destination.records, []record{item}) {
		t.Fatalf("destination = %+v, want one copy of %+v", destination.records, item)
	}
}

func TestRetryAfterPartialWrite(t *testing.T) {
	t.Parallel()

	source := []record{
		{id: firstRecordID, name: "First record"},
		{id: "demo-2", name: "Second record"},
		{id: "demo-3", name: "Third record"},
	}
	destination := memoryDestination{}

	err := transfer(source, func(item record) error {
		if item.id == source[1].id {
			return errDestinationUnavailable
		}

		return destination.put(item)
	})
	if !errors.Is(err, errDestinationUnavailable) {
		t.Fatalf("first transfer = %v, want unavailable destination", err)
	}

	if !slices.Equal(destination.records, source[:1]) {
		t.Fatalf("destination after failure = %+v, want the first record", destination.records)
	}

	err = transfer(source, destination.put)
	if err != nil || !slices.Equal(destination.records, source) {
		t.Fatalf("retry = %v, got %+v, want %+v", err, destination.records, source)
	}
}

func TestReplayDoesNotDuplicate(t *testing.T) {
	t.Parallel()

	source := []record{{id: firstRecordID, name: "Example record"}}
	destination := memoryDestination{}

	for range 2 {
		err := transfer(source, destination.put)
		if err != nil {
			t.Fatalf("transfer: %v", err)
		}
	}

	if !slices.Equal(destination.records, source) {
		t.Fatalf("destination = %+v, want one copy of %+v", destination.records, source[0])
	}
}
