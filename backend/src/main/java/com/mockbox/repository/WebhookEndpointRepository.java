package com.mockbox.repository;

import com.mockbox.entity.WebhookEndpoint;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface WebhookEndpointRepository extends JpaRepository<WebhookEndpoint, Long> {

    Optional<WebhookEndpoint> findByPublicId(String publicId);

    List<WebhookEndpoint> findAllByOrderByCreatedAtDescIdDesc();

    List<WebhookEndpoint> findByRetentionDaysIsNotNull();

    @Modifying
    @Query("update WebhookEndpoint e set e.lastReceivedAt = :at where e.id = :id")
    void markReceived(@Param("id") Long id, @Param("at") Instant at);
}
