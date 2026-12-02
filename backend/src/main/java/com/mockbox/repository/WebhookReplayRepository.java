package com.mockbox.repository;

import com.mockbox.dto.ReplaySummary;
import com.mockbox.entity.WebhookReplay;
import java.util.List;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface WebhookReplayRepository extends JpaRepository<WebhookReplay, Long> {

    @Query("select r.id from WebhookReplay r where r.endpoint.id = :endpointId order by r.id desc")
    List<Long> findIds(@Param("endpointId") Long endpointId, Pageable pageable);

    @Modifying
    @Query("delete from WebhookReplay r where r.endpoint.id = :endpointId and r.id <= :maxId")
    void deleteUpTo(@Param("endpointId") Long endpointId, @Param("maxId") Long maxId);

    String SUMMARY = "select new com.mockbox.dto.ReplaySummary(r.id, e.id, e.name, r.eventId, r.method, "
            + "r.destinationUrl, r.responseStatus, r.errorMessage, r.durationMs, r.createdAt) "
            + "from WebhookReplay r join r.endpoint e ";

    @Query(value = SUMMARY + "order by r.createdAt desc, r.id desc",
            countQuery = "select count(r) from WebhookReplay r")
    Page<ReplaySummary> findSummaries(Pageable pageable);

    @Query(value = SUMMARY + "where r.eventId = :eventId order by r.createdAt desc, r.id desc",
            countQuery = "select count(r) from WebhookReplay r where r.eventId = :eventId")
    Page<ReplaySummary> findSummariesByEvent(@Param("eventId") Long eventId, Pageable pageable);
}
