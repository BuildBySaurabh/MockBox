package com.mockbox.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;

@Entity
@Table(name = "recording_session")
public class RecordingSession {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "name", nullable = false, length = 100)
    private String name;

    @Column(name = "status", nullable = false, length = 16)
    private String status;

    @Column(name = "mask_body_fields", nullable = false)
    private boolean maskBodyFields;

    @Column(name = "include_bodies", nullable = false)
    private boolean includeBodies;

    @Column(name = "environment_name", length = 100)
    private String environmentName;

    @Column(name = "entry_count", nullable = false, updatable = false)
    private int entryCount;

    @Column(name = "dropped_count", nullable = false, updatable = false)
    private int droppedCount;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt;

    @Column(name = "stopped_at")
    private Instant stoppedAt;

    public Long getId() { return id; }
    public String getName() { return name; }
    public void setName(String name) { this.name = name; }
    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }
    public boolean isMaskBodyFields() { return maskBodyFields; }
    public void setMaskBodyFields(boolean maskBodyFields) { this.maskBodyFields = maskBodyFields; }
    public boolean isIncludeBodies() { return includeBodies; }
    public void setIncludeBodies(boolean includeBodies) { this.includeBodies = includeBodies; }
    public String getEnvironmentName() { return environmentName; }
    public void setEnvironmentName(String environmentName) { this.environmentName = environmentName; }
    public int getEntryCount() { return entryCount; }
    public void setEntryCount(int entryCount) { this.entryCount = entryCount; }
    public int getDroppedCount() { return droppedCount; }
    public void setDroppedCount(int droppedCount) { this.droppedCount = droppedCount; }
    public Instant getCreatedAt() { return createdAt; }
    public void setCreatedAt(Instant createdAt) { this.createdAt = createdAt; }
    public Instant getStoppedAt() { return stoppedAt; }
    public void setStoppedAt(Instant stoppedAt) { this.stoppedAt = stoppedAt; }
}
