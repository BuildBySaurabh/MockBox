package com.mockbox.entity;

/** How MockBox processed an incoming webhook. Only RECEIVED counts as successful. */
public enum WebhookOutcome {
    RECEIVED, REJECTED_DISABLED, REJECTED_EXPIRED, REJECTED_METHOD, REJECTED_AUTH, REJECTED_TOO_LARGE
}
