package com.mockbox.service;

import com.mockbox.entity.AppSetting;
import com.mockbox.repository.AppSettingRepository;
import java.util.Optional;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Small persisted key/value settings. */
@Service
@Transactional
public class SettingsService {

    public static final String CHAOS_MASTER = "chaos.master";
    public static final String ACTIVE_ENVIRONMENT = "environment.active";

    private final AppSettingRepository repository;

    public SettingsService(AppSettingRepository repository) {
        this.repository = repository;
    }

    @Transactional(readOnly = true)
    public Optional<String> get(String key) {
        return repository.findById(key).map(AppSetting::getValue);
    }

    public void set(String key, String value) {
        repository.save(new AppSetting(key, value));
    }

    public void remove(String key) {
        repository.findById(key).ifPresent(repository::delete);
    }
}
