package com.mockbox.repository;

import com.mockbox.entity.ChaosRule;
import java.time.Instant;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;

public interface ChaosRuleRepository extends JpaRepository<ChaosRule, Long> {

    List<ChaosRule> findAllByOrderByPriorityDescIdAsc();

    List<ChaosRule> findByEnabledTrueAndActiveUntilAfter(Instant now);
}
