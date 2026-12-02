package com.mockbox.repository;

import com.mockbox.entity.WebhookEvent;
import com.mockbox.entity.WebhookOutcome;
import java.time.Instant;
import java.util.Collection;
import java.util.List;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface WebhookEventRepository
        extends JpaRepository<WebhookEvent, Long>, JpaSpecificationExecutor<WebhookEvent> {

    /** Rows of [endpointId, total, failed]. */
    @Query("""
            select e.endpoint.id, count(e),
                   sum(case when e.outcome = com.mockbox.entity.WebhookOutcome.RECEIVED then 0 else 1 end)
            from WebhookEvent e group by e.endpoint.id""")
    List<Object[]> countByEndpoint();

    long countByOutcome(WebhookOutcome outcome);

    long countByReceivedAtGreaterThanEqual(Instant since);

    /** Newest first; used to find where a retention limit is exceeded. */
    @Query("select e.id from WebhookEvent e where e.endpoint.id = :endpointId and e.outcome in :outcomes "
            + "order by e.id desc")
    List<Long> findIds(@Param("endpointId") Long endpointId,
            @Param("outcomes") Collection<WebhookOutcome> outcomes, Pageable pageable);

    @Modifying
    @Query("delete from WebhookEvent e where e.endpoint.id = :endpointId and e.outcome in :outcomes "
            + "and e.id <= :maxId")
    void deleteUpTo(@Param("endpointId") Long endpointId,
            @Param("outcomes") Collection<WebhookOutcome> outcomes, @Param("maxId") Long maxId);

    @Modifying
    @Query("delete from WebhookEvent e where e.endpoint.id = :endpointId and e.receivedAt < :before")
    void deleteOlderThan(@Param("endpointId") Long endpointId, @Param("before") Instant before);

    @Modifying
    @Query("delete from WebhookEvent e where e.endpoint.id = :endpointId")
    void deleteByEndpoint(@Param("endpointId") Long endpointId);

    @Modifying
    @Query("delete from WebhookEvent e")
    void deleteAllEvents();
}
