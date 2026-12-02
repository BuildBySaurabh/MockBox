package com.mockbox.repository;

import com.mockbox.entity.RecordingSession;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface RecordingSessionRepository extends JpaRepository<RecordingSession, Long> {

    List<RecordingSession> findAllByOrderByIdDesc();

    Optional<RecordingSession> findFirstByStatusInOrderByIdDesc(Collection<String> statuses);

    /** Counters are updated in the database, so concurrent captures cannot lose an increment. */
    @Modifying
    @Query("update RecordingSession s set s.entryCount = s.entryCount + 1 where s.id = :id")
    void countEntry(@Param("id") Long id);

    @Modifying
    @Query("update RecordingSession s set s.droppedCount = s.droppedCount + 1 where s.id = :id")
    void countDropped(@Param("id") Long id);
}
