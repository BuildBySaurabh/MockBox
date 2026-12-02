package com.mockbox.repository;

import com.mockbox.entity.RecordedEntry;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;

public interface RecordedEntryRepository
        extends JpaRepository<RecordedEntry, Long>, JpaSpecificationExecutor<RecordedEntry> {

    List<RecordedEntry> findBySessionIdOrderByIdAsc(long sessionId);
}
