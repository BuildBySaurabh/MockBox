package com.mockbox.repository;

import com.mockbox.entity.TrafficReplay;
import java.util.List;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface TrafficReplayRepository
        extends JpaRepository<TrafficReplay, Long>, JpaSpecificationExecutor<TrafficReplay> {

    @Query("select r.id from TrafficReplay r where r.sessionId = :sessionId order by r.id desc")
    List<Long> findIds(@Param("sessionId") long sessionId, Pageable pageable);

    @Modifying
    @Query("delete from TrafficReplay r where r.sessionId = :sessionId and r.id <= :maxId")
    void deleteUpTo(@Param("sessionId") long sessionId, @Param("maxId") Long maxId);
}
