package com.mockbox.repository;

import com.mockbox.entity.RequestHistory;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;

public interface RequestHistoryRepository
        extends JpaRepository<RequestHistory, Long>, JpaSpecificationExecutor<RequestHistory> {

    long countByResponseStatusLessThan(int status);

    @Query("select avg(r.responseTimeMs) from RequestHistory r")
    Double averageResponseTimeMs();

    @Modifying
    @Query("delete from RequestHistory r")
    int deleteAllHistory();
}
