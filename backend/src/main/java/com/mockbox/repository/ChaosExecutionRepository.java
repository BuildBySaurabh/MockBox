package com.mockbox.repository;

import com.mockbox.entity.ChaosExecution;
import java.util.List;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface ChaosExecutionRepository
        extends JpaRepository<ChaosExecution, Long>, JpaSpecificationExecutor<ChaosExecution> {

    @Query("select e.id from ChaosExecution e order by e.id desc")
    List<Long> findIdsNewestFirst(Pageable pageable);

    @Modifying
    @Query("delete from ChaosExecution e where e.id <= :maxId")
    void deleteUpTo(@Param("maxId") Long maxId);

    @Modifying
    @Query("delete from ChaosExecution e")
    void deleteAllExecutions();
}
