package utils;

import java.io.IOException;
import java.io.InputStream;
import java.util.Properties;

/**
 * Config.java
 *
 * All configuration is read from src/test/resources/config.properties.
 * That file is in .gitignore — credentials are never committed to source control.
 *
 * To change any setting, edit config.properties only — no code changes needed.
 */
public class Config {

    private static final Properties props = loadProperties();

    private static Properties loadProperties() {
        Properties p = new Properties();
        try (InputStream in = Config.class.getClassLoader()
                .getResourceAsStream("config.properties")) {
            if (in == null) {
                throw new RuntimeException(
                    "config.properties not found on the classpath. "
                    + "Make sure src/test/resources/config.properties exists."
                );
            }
            p.load(in);
        } catch (IOException e) {
            throw new RuntimeException("Failed to load config.properties", e);
        }
        return p;
    }

    // ── Salesforce connection ─────────────────────────────────────────────────

    /** Salesforce My Domain URL, e.g. https://myorg.my.salesforce.com */
    public static final String BASE_URL =
        props.getProperty("sf.base.url");

    /** Login username */
    public static final String USERNAME =
        props.getProperty("sf.username");

    /** Login password */
    public static final String PASSWORD =
        props.getProperty("sf.password");

    /** OAuth Connected App client ID */
    public static final String CLIENT_ID =
        props.getProperty("sf.client.id", "");

    /** OAuth Connected App client secret */
    public static final String CLIENT_SECRET =
        props.getProperty("sf.client.secret", "");

    /** OAuth token endpoint (derived from BASE_URL — not a separate property) */
    public static final String TOKEN_URL =
        BASE_URL + "/services/oauth2/token";

    // ── Browser settings ──────────────────────────────────────────────────────

    /** Browser to launch: "chrome" or "firefox" */
    public static final String BROWSER =
        props.getProperty("sf.browser", "chrome");

    /** true = headless (no window); false = show browser window */
    public static final boolean HEADLESS =
        Boolean.parseBoolean(props.getProperty("sf.headless", "false"));

    // ── Timing settings ───────────────────────────────────────────────────────

    /**
     * Maximum seconds to wait for a locator before the test fails.
     * Default: 20 seconds.
     */
    public static final int WAIT_TIMEOUT =
        Integer.parseInt(props.getProperty("sf.wait.timeout", "20"));

    /**
     * Milliseconds (NOT seconds) to pause between UI actions — mirrors
     * Playwright's slow_mo option.
     *
     *   600  → 0.6 s pause  (default — good for most Salesforce orgs)
     *   1000 → 1.0 s pause  (slower network or org)
     *   0    → no pauses    (fastest, may be flaky)
     *
     * Controlled via sf.slow.mo.ms in config.properties.
     */
    public static final int SLOW_MO_MS =
        Integer.parseInt(props.getProperty("sf.slow.mo.ms", "600"));
}
