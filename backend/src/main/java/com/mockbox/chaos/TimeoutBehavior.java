package com.mockbox.chaos;

/** What happens after the configured wait of a TIMEOUT rule. */
public enum TimeoutBehavior {
    /** The server gives up on the client's request. */
    RESPOND_408,
    /** MockBox plays a gateway whose upstream did not answer. */
    RESPOND_504,
    /** No response at all; the connection is closed. Clients with a shorter limit time out first. */
    CLOSE_CONNECTION
}
