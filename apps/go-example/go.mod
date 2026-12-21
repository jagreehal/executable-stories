module example

go 1.26.0

require github.com/jagreehal/executable-stories/packages/executable-stories-go v0.0.0

require (
	github.com/cespare/xxhash/v2 v2.3.0 // indirect
	go.opentelemetry.io/otel v1.48.0 // indirect
	go.opentelemetry.io/otel/trace v1.48.0 // indirect
)

replace github.com/jagreehal/executable-stories/packages/executable-stories-go => ../../packages/executable-stories-go
