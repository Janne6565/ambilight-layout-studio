// Package web embeds the built frontend.
package web

import (
	"embed"
	"io/fs"
)

//go:embed all:dist
var dist embed.FS

// Assets returns the built frontend.
func Assets() (fs.FS, error) { return fs.Sub(dist, "dist") }
