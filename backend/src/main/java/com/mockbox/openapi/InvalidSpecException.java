package com.mockbox.openapi;

import java.util.List;

public class InvalidSpecException extends RuntimeException {

    private final transient List<String> errors;

    public InvalidSpecException(List<String> errors) {
        super(String.join(" ", errors));
        this.errors = List.copyOf(errors);
    }

    public List<String> getErrors() {
        return errors;
    }
}
