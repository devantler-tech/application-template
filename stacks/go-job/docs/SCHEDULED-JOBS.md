# Scheduled Go jobs

Run `go test ./...` and `go run .`. The latter transfers a made-up record into an
in-memory destination, logs the count and exits. It needs no credentials.

## Connect your systems

1. Replace the sample source in `main.go` with the connector that reads pending
   records. Preserve each record's stable source ID across retries.
2. Replace `memoryDestination.put` with a durable write keyed by that ID. Use a
   unique constraint or the destination's idempotency key and make the write
   atomic. The demo stores rows only for the life of the process. A scheduled
   retry starts a new process and must see previously committed writes in the
   real destination.
3. Keep the tests for a partial write and replay. Add a connector test for a
   write that succeeded but whose response was lost. Return errors to the job
   so it exits nonzero and the scheduler can retry.

## Set the schedule

With `--tenancy`, set `spec.schedule` and `spec.timeZone` in
`deploy/cronjob.yaml`. The starter runs daily at 06:00 UTC and skips overlapping
runs. A run can start up to 10 minutes late. Each Job has a 30-minute deadline
and allows up to two retries. Without tenancy, set the schedule and retry limits
in the scheduler that invokes your binary. See the [Kubernetes CronJob guide](https://kubernetes.io/docs/concepts/workloads/controllers/cron-jobs/).

## Detect failed or missed runs

From an authorized tenant namespace, use `kubectl describe cronjob <name>` to
check the last scheduled time and controller events, then `kubectl get jobs`
and `kubectl logs job/<job-name>` to check the outcome. A failed Job and a
missing Job require separate alerts. Alert if a Job fails and if a scheduled
Job has not succeeded by the expected time plus the start allowance and Job
deadline. Comparing on the schedule catches a missed run even when there is no
Job to report a failure.
