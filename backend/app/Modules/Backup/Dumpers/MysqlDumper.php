<?php
namespace App\Modules\Backup\Dumpers;
use App\Modules\Backup\Contracts\DatabaseDumper;
use RuntimeException;

class MysqlDumper implements DatabaseDumper {
    public function __construct(
        private string $host, private int $port, private string $database,
        private string $username, private string $password,
    ) {}

    public function dump(): string {
        $tmp = tempnam(sys_get_temp_dir(), 'dbdump').'.sql';

        // Credentials go in a private option file, never on the command line
        // (other users on a shared host can read process arguments).
        $cnf = tempnam(sys_get_temp_dir(), 'mycnf');
        chmod($cnf, 0600);
        file_put_contents($cnf, sprintf(
            "[client]\nuser=%s\npassword=%s\nhost=%s\nport=%d\n",
            $this->quote($this->username), $this->quote($this->password), $this->quote($this->host), $this->port,
        ));

        try {
            $cmd = sprintf(
                'mysqldump --defaults-extra-file=%s --single-transaction --quick %s > %s',
                escapeshellarg($cnf), escapeshellarg($this->database), escapeshellarg($tmp),
            );
            exec($cmd, $out, $code);
        } finally {
            @unlink($cnf);
        }
        if ($code !== 0) {
            @unlink($tmp);
            throw new RuntimeException('mysqldump failed with exit code '.$code);
        }
        return $tmp;
    }

    /** Quote a value for a MySQL option file. */
    private function quote(string $v): string {
        return '"'.str_replace(['\\', '"'], ['\\\\', '\\"'], $v).'"';
    }
}
