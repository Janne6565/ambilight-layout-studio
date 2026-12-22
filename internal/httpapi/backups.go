package httpapi

import (
	"errors"
	"log/slog"
	"net/http"

	"github.com/Janne6565/ambilight-layout-studio/internal/backup"
)

func listBackups(backups *backup.Store) http.HandlerFunc {
	return func(w http.ResponseWriter, _ *http.Request) {
		list, err := backups.List()
		if err != nil {
			slog.Error("list backups", "err", err)
			problem(w, http.StatusInternalServerError, "Die Sicherungen konnten nicht gelesen werden.")
			return
		}
		respond(w, http.StatusOK, list)
	}
}

// findBackup reads the backup named in the path, or answers the request itself.
func findBackup(w http.ResponseWriter, r *http.Request, backups *backup.Store) (backup.Backup, bool) {
	saved, err := backups.Get(r.PathValue("id"))
	switch {
	case errors.Is(err, backup.ErrNotFound):
		problem(w, http.StatusNotFound, "Diese Sicherung gibt es nicht mehr.")
	case err != nil:
		slog.Error("read backup", "err", err)
		problem(w, http.StatusInternalServerError, "Die Sicherung konnte nicht gelesen werden.")
	}
	return saved, err == nil
}
