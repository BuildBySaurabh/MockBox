package com.mockbox.repository;

import com.mockbox.entity.HttpVerb;
import com.mockbox.entity.MockEndpoint;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface MockEndpointRepository extends JpaRepository<MockEndpoint, Long> {

    Optional<MockEndpoint> findByMethodAndPath(HttpVerb method, String path);

    boolean existsByMethodAndPath(HttpVerb method, String path);

    boolean existsByMethodAndPathAndIdNot(HttpVerb method, String path, Long id);

    List<MockEndpoint> findAllByOrderByUpdatedAtDescIdDesc();

    long countByEnabledTrue();
}
