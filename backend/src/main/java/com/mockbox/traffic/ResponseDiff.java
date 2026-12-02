package com.mockbox.traffic;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.TreeMap;
import java.util.TreeSet;

/** Compares an original response with a replayed one. */
public final class ResponseDiff {

    private static final int MAX_LINES = 1500;
    /** These differ between any two responses, so they are not reported. */
    private static final Set<String> VOLATILE = Set.of(
            "date", "content-length", "connection", "keep-alive", "transfer-encoding");

    public enum Kind { SAME, CHANGED, ADDED, REMOVED }

    public record HeaderDiff(String name, String original, String replay, Kind kind) {}

    public record Line(Kind kind, String text) {}

    /** {@code lines} is empty when the bodies are too long for a line-by-line comparison. */
    public record BodyDiff(boolean same, boolean tooLarge, List<Line> lines) {}

    private ResponseDiff() {
    }

    public static List<HeaderDiff> headers(Map<String, List<String>> original, Map<String, List<String>> replay) {
        Map<String, String> before = lower(original);
        Map<String, String> after = lower(replay);
        Set<String> names = new TreeSet<>(before.keySet());
        names.addAll(after.keySet());
        List<HeaderDiff> result = new ArrayList<>();
        for (String name : names) {
            if (VOLATILE.contains(name)) {
                continue;
            }
            String a = before.get(name);
            String b = after.get(name);
            Kind kind = a == null ? Kind.ADDED : b == null ? Kind.REMOVED : a.equals(b) ? Kind.SAME : Kind.CHANGED;
            result.add(new HeaderDiff(name, a, b, kind));
        }
        return result;
    }

    private static Map<String, String> lower(Map<String, List<String>> headers) {
        Map<String, String> result = new TreeMap<>();
        headers.forEach((name, values) ->
                result.merge(name.toLowerCase(Locale.ROOT), String.join(", ", values), (a, b) -> a + ", " + b));
        return result;
    }

    /** Line diff using the longest common subsequence. */
    public static BodyDiff body(String original, String replay) {
        String a = original == null ? "" : original;
        String b = replay == null ? "" : replay;
        String[] left = a.isEmpty() ? new String[0] : a.split("\r?\n", -1);
        String[] right = b.isEmpty() ? new String[0] : b.split("\r?\n", -1);
        if (left.length > MAX_LINES || right.length > MAX_LINES) {
            return new BodyDiff(a.equals(b), true, List.of());
        }
        int[][] common = new int[left.length + 1][right.length + 1];
        for (int i = left.length - 1; i >= 0; i--) {
            for (int j = right.length - 1; j >= 0; j--) {
                common[i][j] = left[i].equals(right[j])
                        ? common[i + 1][j + 1] + 1 : Math.max(common[i + 1][j], common[i][j + 1]);
            }
        }
        List<Line> lines = new ArrayList<>();
        int i = 0;
        int j = 0;
        while (i < left.length || j < right.length) {
            if (i < left.length && j < right.length && left[i].equals(right[j])) {
                lines.add(new Line(Kind.SAME, left[i]));
                i++;
                j++;
            } else if (i < left.length && (j == right.length || common[i + 1][j] >= common[i][j + 1])) {
                lines.add(new Line(Kind.REMOVED, left[i++]));
            } else {
                lines.add(new Line(Kind.ADDED, right[j++]));
            }
        }
        return new BodyDiff(a.equals(b), false, lines);
    }
}
