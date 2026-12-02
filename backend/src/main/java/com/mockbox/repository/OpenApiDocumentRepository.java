package com.mockbox.repository;

import com.mockbox.entity.OpenApiDocument;
import org.springframework.data.jpa.repository.JpaRepository;

public interface OpenApiDocumentRepository extends JpaRepository<OpenApiDocument, Long> {
}
