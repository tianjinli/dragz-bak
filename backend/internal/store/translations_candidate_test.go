package store

import (
	"context"
	"testing"

	"github.com/DATA-DOG/go-sqlmock"
)

func TestUntranslatedEntitiesScopesCandidatesToNamespace(t *testing.T) {
	db, mock, err := sqlmock.New()
	if err != nil {
		t.Fatalf("sqlmock: %v", err)
	}
	mock.ExpectQuery(`SELECT e.code::text AS code`).
		WithArgs("en", "%menu%", "menu").
		WillReturnRows(sqlmock.NewRows([]string{"code", "source"}).
			AddRow("menu.dashboard", "工作台"))
	mock.ExpectClose()

	repo := NewAuthRepository(&DB{DB: db})
	items, err := repo.UntranslatedEntities(context.Background(), "en", "menu", "menu")
	if err != nil {
		t.Fatalf("UntranslatedEntities: %v", err)
	}
	if len(items) != 1 || items[0].Code != "menu.dashboard" {
		t.Fatalf("items = %+v, want only menu.dashboard", items)
	}
	if err := db.Close(); err != nil {
		t.Fatalf("close db: %v", err)
	}
	if err := mock.ExpectationsWereMet(); err != nil {
		t.Fatalf("sql expectations: %v", err)
	}
}
