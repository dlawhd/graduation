// DB 연결을 기다린 시간과 SQL 준비 및 실행 시간을 나누어 기록한다.
package shop.esjh.memoryjar.monitoring;

import org.hibernate.BaseSessionEventListener;

/**
 * Hibernate가 원래 실행하는 DB 작업의 시작·끝만 관찰한다. 연결·SQL·결과·파라미터는 받지 않는다.
 * 연결 획득은 풀 대기와 연결 제공 처리를 포함하며, 실행 시간은 JDBC 호출의 벽시계 시간이다.
 */
public class ReadDatabaseDiagnosticsListener extends BaseSessionEventListener {
    private LoginDiagnostics.DatabaseMeasurement acquisition, preparation, execution, batch;

    // DB 연결 확보 시작 시점을 기록한다.
    @Override public void jdbcConnectionAcquisitionStart() { acquisition = LoginDiagnostics.beginDatabaseOperation(); }
    // DB 연결 확보 완료 시점을 기록한다.
    @Override public void jdbcConnectionAcquisitionEnd() {
        LoginDiagnostics.endDatabaseOperation(LoginDiagnostics.DatabaseOperation.CONNECTION_ACQUIRE, acquisition);
        acquisition = null;
    }
    // SQL 준비 시작 시점을 기록한다.
    @Override public void jdbcPrepareStatementStart() { preparation = LoginDiagnostics.beginDatabaseOperation(); }
    // SQL 준비 완료 시점을 기록한다.
    @Override public void jdbcPrepareStatementEnd() {
        LoginDiagnostics.endDatabaseOperation(LoginDiagnostics.DatabaseOperation.STATEMENT_PREPARE, preparation);
        preparation = null;
    }
    // SQL 실행 시작 시점을 기록한다.
    @Override public void jdbcExecuteStatementStart() { execution = LoginDiagnostics.beginDatabaseOperation(); }
    // SQL 실행 완료 시점을 기록한다.
    @Override public void jdbcExecuteStatementEnd() {
        LoginDiagnostics.endDatabaseOperation(LoginDiagnostics.DatabaseOperation.STATEMENT_EXECUTE, execution);
        execution = null;
    }
    // 일괄 실행 시작 시점을 기록한다.
    @Override public void jdbcExecuteBatchStart() { batch = LoginDiagnostics.beginDatabaseOperation(); }
    // 일괄 실행 완료 시점을 기록한다.
    @Override public void jdbcExecuteBatchEnd() {
        LoginDiagnostics.endDatabaseOperation(LoginDiagnostics.DatabaseOperation.BATCH_EXECUTE, batch);
        batch = null;
    }
}
