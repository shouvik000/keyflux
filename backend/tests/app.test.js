import { test } from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import app from "../src/app.js";
import express from "express";
import errorHandler from "../src/middleware/errorHandler.js";

test("GET / should return KeyFlux welcome message", async () => {
    const response = await request(app).get("/");

    assert.equal(response.status, 200);
    assert.equal(response.body.success, true);
    assert.equal(response.body.message, "Welcome to KeyFlux API");
    assert.equal(response.body.version, "1.0.0");
});

test("GET /api/health should return healthy status", async () => {
    const response = await request(app).get("/api/health");

    assert.equal(response.status, 200);
    assert.equal(response.body.success, true);
    assert.equal(response.body.service, "keyflux-backend");
    assert.equal(response.body.status, "healthy");

    assert.ok(
        !Number.isNaN(Date.parse(response.body.timestamp)),
        "Timestamp should be a valid date"
    );
});

test("Health endpoint should not expose X-Powered-By header", async () => {
    const response = await request(app).get("/api/health");

    assert.equal(response.headers["x-powered-by"], undefined);
});

test("Centralized error handler should return a safe 500 response", async () => {
    const testApp = express();

    testApp.get("/test-error", (req, res, next) => {
        next(new Error("Sensitive database connection details"));
    });

    testApp.use(errorHandler);

    const response = await request(testApp).get("/test-error");

    assert.equal(response.status, 500);
    assert.equal(response.body.success, false);
    assert.equal(
        response.body.error.code,
        "INTERNAL_SERVER_ERROR"
    );
    assert.equal(
        response.body.error.message,
        "An unexpected error occurred."
    );

    assert.ok(
        !JSON.stringify(response.body).includes(
            "Sensitive database connection details"
        ),
        "Internal error details should not be exposed"
    );
});
test("Unknown routes should return a consistent 404 response", async () => {
    const response = await request(app).get(
        "/api/v1/this-route-does-not-exist"
    );

    assert.equal(response.status, 404);
    assert.equal(response.body.success, false);
    assert.equal(response.body.error.code, "ROUTE_NOT_FOUND");
    assert.equal(
        response.body.error.message,
        "Route GET /api/v1/this-route-does-not-exist not found."
    );
});
test("Malformed JSON should return a safe 400 response", async () => {
    const response = await request(app)
        .post("/api/v1/auth/login")
        .set("Content-Type", "application/json")
        .send("{invalid json");

    assert.equal(response.status, 400);
    assert.equal(response.body.success, false);
    assert.equal(response.body.error.code, "INVALID_JSON");
    assert.equal(
        response.body.error.message,
        "Request body contains invalid JSON."
    );
});
