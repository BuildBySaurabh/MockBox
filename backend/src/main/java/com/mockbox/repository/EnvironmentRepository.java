package com.mockbox.repository;

import com.mockbox.entity.Environment;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;

public interface EnvironmentRepository extends JpaRepository<Environment, Long> {

    List<Environment> findAllByOrderByNameAsc();

    boolean existsByName(String name);
}
