package main

import (
	"errors"
	"slices"
	"testing"
)

func TestTransfer(t *testing.T) {
	t.Parallel()

	item := record{id: "demo-1", name: "Example record"}
	destination := memoryDestination{}

	err := transfer([]record{item}, destination.put)
	if err != nil || !slices.Equal(destination.records, []record{item}) {
		t.Fatalf("transfer = %v, destination = %+v, want one copy of %+v", err, destination.records, item)
	}
}

func TestRetryAfterPartialWrite(t *testing.T) {
	t.Parallel()

	source := []record{
		{id: "demo-1", name: "First record"},
		{id: "demo-2", name: "Second record"},
		{id: "demo-3", name: "Third record"},
	}
	destination := memoryDestination{}
	writeFailure := errors.New("destination temporarily unavailable")

	err := transfer(source, func(item record) error {
		if item.id == source[1].id {
			return writeFailure
		}

		return destination.put(item)
	})
	if !errors.Is(err, writeFailure) || !slices.Equal(destination.records, source[:1]) {
		t.Fatalf("first transfer = %v, destination = %+v, want the write error and first record", err, destination.records)
	}

	err = transfer(source, destination.put)
	if err != nil || !slices.Equal(destination.records, source) {
		t.Fatalf("retry = %v, destination = %+v, want one copy of each source record", err, destination.records)
	}
}

func TestReplayDoesNotDuplicate(t *testing.T) {
	t.Parallel()

	source := []record{{id: "demo-1", name: "Example record"}}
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
